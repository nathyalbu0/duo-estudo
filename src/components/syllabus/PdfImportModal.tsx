import { useMemo, useRef, useState, type CSSProperties, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardPaste, FileText, Loader2, Trash2, Upload, X } from "lucide-react";
import { api } from "../../services/api";
import { extractPdfText, parseEditalText, type ParsedSubject } from "../../utils/pdfParser";
import { PROFILES } from "../../lib/profiles";
import { type Profile, type State } from "../../types";

/**
 * Importador automático de edital: envia o PDF (extração com pdfjs-dist) ou
 * cola o texto do conteúdo programático, detecta matérias e tópicos e mostra
 * uma pré-visualização editável antes de adicionar ao Meu Edital.
 */

interface PreviewTopic {
  id: string;
  name: string;
  selected: boolean;
}
interface PreviewSubject {
  id: string;
  name: string;
  topics: PreviewTopic[];
}

let previewSeq = 0;
function toPreview(subjects: ParsedSubject[]): PreviewSubject[] {
  return subjects.map((subject) => ({
    id: `subj-${previewSeq++}`,
    name: subject.name,
    topics: subject.topics.map((name) => ({ id: `topic-${previewSeq++}`, name, selected: true })),
  }));
}

function normalizeKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

type Step = "source" | "preview";
type SourceTab = "pdf" | "text";

export function EditalImportModal({
  state,
  profile,
  onClose,
  onImported,
}: {
  state: State;
  profile: Profile;
  onClose: () => void;
  onImported: (message: string, subjectNames: string[]) => void;
}) {
  const queryClient = useQueryClient();
  const meta = PROFILES[profile];
  const [step, setStep] = useState<Step>("source");
  const [sourceTab, setSourceTab] = useState<SourceTab>("pdf");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [extracting, setExtracting] = useState("");
  const [extractProgress, setExtractProgress] = useState(0);
  const [pastedText, setPastedText] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<PreviewSubject[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingTopicKeys = useMemo(() => {
    const subjectNameById = new Map(state.subjects.map((s) => [s.id, s.name]));
    return new Set(
      state.topics
        .filter((t) => t.profile === profile)
        .map((t) => `${normalizeKey(subjectNameById.get(t.subjectId) ?? "")}::${normalizeKey(t.name)}`),
    );
  }, [state, profile]);

  const selectedSubjects = preview
    .map((subject) => ({
      name: subject.name.trim(),
      topics: subject.topics.filter((t) => t.selected && t.name.trim()).map((t) => t.name.trim()),
      // Matéria detectada sem tópicos entra vazia; desmarcar todos os
      // tópicos de uma matéria a exclui da importação.
      emptySubject: subject.topics.length === 0,
    }))
    .filter((subject) => subject.name && (subject.topics.length > 0 || subject.emptySubject));
  const selectedTopicCount = selectedSubjects.reduce((acc, s) => acc + s.topics.length, 0);
  const totalTopicCount = preview.reduce((acc, s) => acc + s.topics.length, 0);

  const analyze = (text: string, origin: string) => {
    const subjects = parseEditalText(text);
    if (subjects.length === 0 || subjects.every((s) => s.topics.length === 0)) {
      setError(
        `Não consegui detectar matérias e tópicos em ${origin}. ` +
          "Confira se o arquivo/texto contém a seção de Conteúdo Programático " +
          "(ou Conhecimentos Gerais/Específicos) e tente de novo — ou cole só o trecho do conteúdo programático na aba ao lado.",
      );
      return;
    }
    setError("");
    setPreview(toPreview(subjects));
    setStep("preview");
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Esse arquivo não é um PDF. Selecione o edital em .pdf ou cole o texto na aba ao lado.");
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      setError("Esse PDF passa de 60 MB. Tente um arquivo menor ou cole o texto do conteúdo programático.");
      return;
    }
    setFileName(file.name);
    setExtracting("Abrindo o PDF…");
    setExtractProgress(0);
    try {
      const text = await extractPdfText(file, (page, total) => {
        setExtracting(`Lendo o PDF… página ${page} de ${total}`);
        setExtractProgress(total > 0 ? Math.round((page / total) * 100) : 0);
      });
      setExtracting("");
      setExtractProgress(0);
      if (text.replace(/\s/g, "").length < 200) {
        setError(
          "O PDF quase não tem texto extraível (pode ser um edital escaneado como imagem). " +
            "Nesse caso, copie o conteúdo programático de outra fonte e cole na aba “Colar Texto do Edital”.",
        );
        return;
      }
      analyze(text, `“${file.name}”`);
    } catch (err) {
      setExtracting("");
      setExtractProgress(0);
      const message = err instanceof Error ? err.message : "";
      setError(
        "Não consegui ler esse PDF agora" +
          (message ? ` (${message})` : "") +
          ". Tente de novo ou cole o texto do conteúdo programático na aba ao lado.",
      );
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void handleFile(event.dataTransfer.files?.[0]);
  };

  const importMutation = useMutation({
    mutationFn: () =>
      api.importEdital({
        profile,
        subjects: selectedSubjects.map((s) => ({ name: s.name, topics: s.topics })),
      }),
    onSuccess: (result) => {
      const parts: string[] = [];
      if (result.topicsAdded > 0) {
        parts.push(
          `${result.topicsAdded} ${result.topicsAdded === 1 ? "tópico adicionado" : "tópicos adicionados"}` +
            (result.subjectsAdded > 0
              ? ` em ${result.subjectsAdded} ${result.subjectsAdded === 1 ? "matéria nova" : "matérias novas"}`
              : ""),
        );
      } else if (result.subjectsAdded > 0) {
        parts.push(
          `${result.subjectsAdded} ${result.subjectsAdded === 1 ? "matéria adicionada" : "matérias adicionadas"}`,
        );
      }
      if (result.skipped > 0) {
        parts.push(
          result.skipped === 1
            ? "1 tópico já existia e foi ignorado"
            : `${result.skipped} tópicos já existiam e foram ignorados`,
        );
      }
      onImported(
        parts.length > 0 ? `Edital importado: ${parts.join("; ")}.` : "Nada novo para importar: tudo já estava no seu edital.",
        selectedSubjects.map((s) => s.name),
      );
      onClose();
    },
    onError: (err) =>
      setError(
        err instanceof Error && err.message
          ? `Não consegui importar agora. ${err.message}`
          : "Não consegui importar agora. Verifique a conexão e tente de novo.",
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });

  const patchSubject = (id: string, patch: Partial<PreviewSubject>) =>
    setPreview((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const patchTopic = (subjectId: string, topicId: string, patch: Partial<PreviewTopic>) =>
    setPreview((prev) =>
      prev.map((s) =>
        s.id === subjectId
          ? { ...s, topics: s.topics.map((t) => (t.id === topicId ? { ...t, ...patch } : t)) }
          : s,
      ),
    );
  const setAllSelected = (selected: boolean) =>
    setPreview((prev) =>
      prev.map((s) => ({ ...s, topics: s.topics.map((t) => ({ ...t, selected })) })),
    );

  // Portal no body: a animação "rise" da aba criaria um bloco de contenção
  // para o fixed e o modal iria parar no fim da página.
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Importar edital"
      onClick={onClose}
    >
      <div
        className="rise flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-3xl border border-white/[0.1] bg-[#111116]/90 shadow-2xl shadow-black/60 backdrop-blur-xl md:max-h-[92dvh]"
        style={{ "--profile": meta.color } as CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-white">Importar Edital</h2>
            <p className="mt-0.5 text-sm text-[#71717A]">
              {step === "source"
                ? "Envie o PDF do edital ou cole o conteúdo programático."
                : "Confira o que foi detectado, ajuste o que precisar e confirme."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar importador de edital"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-white"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        {step === "source" ? (
          <div className="overflow-y-auto px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
            <div
              className="flex rounded-full border border-white/[0.06] bg-white/[0.03] p-1"
              role="tablist"
              aria-label="Forma de importar o edital"
            >
              {(
                [
                  { id: "pdf", label: "Enviar PDF", icon: FileText },
                  { id: "text", label: "Colar Texto do Edital", icon: ClipboardPaste },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = sourceTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSourceTab(tab.id);
                      setError("");
                    }}
                    className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-2 text-center text-[13px] font-semibold leading-tight transition hover:text-white md:gap-2 md:px-3 md:text-sm"
                    style={active ? { background: meta.color, color: "#fff" } : { color: "#A1A1AA" }}
                  >
                    <Icon size={16} aria-hidden /> {tab.label}
                  </button>
                );
              })}
            </div>

            {sourceTab === "pdf" ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className="mt-4 rounded-3xl border border-dashed px-4 py-8 text-center transition md:px-5 md:py-10"
                style={{
                  borderColor: dragging ? meta.color : "rgba(255,255,255,0.14)",
                  background: dragging ? meta.soft : "rgba(255,255,255,0.02)",
                }}
              >
                {extracting ? (
                  <>
                    <Loader2 size={28} aria-hidden className="mx-auto animate-spin" style={{ color: meta.accent }} />
                    <p role="status" className="mt-3 text-sm font-medium tabular-nums text-white">
                      {extracting}
                    </p>
                    {fileName && <p className="mt-1 truncate text-xs text-[#71717A]">{fileName}</p>}
                    <div
                      className="mx-auto mt-4 h-1 max-w-xs overflow-hidden rounded-full bg-white/[0.06]"
                      role="progressbar"
                      aria-label="Progresso da leitura do PDF"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={extractProgress}
                    >
                      <div
                        className="progress-fill h-full rounded-full"
                        style={{ width: `${extractProgress}%`, background: meta.color }}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <Upload size={28} aria-hidden className="mx-auto text-[#71717A]" />
                    <p className="mt-3 text-sm font-medium text-white">
                      Arraste o PDF do edital para cá
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#71717A]">
                      A seção de Conteúdo Programático é localizada automaticamente.
                      <br />
                      Suporta editais longos, de 50 a 70 páginas ou mais.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-profile mt-4 min-h-11 rounded-full px-5 py-2.5 text-sm font-semibold"
                    >
                      Selecionar arquivo .pdf
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      aria-label="Selecionar arquivo PDF do edital"
                      className="hidden"
                      onChange={(e) => {
                        void handleFile(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </>
                )}
              </div>
            ) : (
              <div className="mt-4">
                <label className="block">
                  <span className="sr-only">Texto do conteúdo programático do edital</span>
                  <textarea
                    aria-label="Texto do conteúdo programático do edital"
                    rows={10}
                    placeholder={
                      "Cole aqui o conteúdo programático, por exemplo:\n\n" +
                      "LÍNGUA PORTUGUESA: 1. Interpretação de textos. 2. Ortografia. 3. Sintaxe.\n" +
                      "DIREITO CONSTITUCIONAL: princípios fundamentais; direitos e garantias; organização do Estado."
                    }
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    className="!rounded-2xl !border-white/[0.06] !bg-black/30 leading-relaxed placeholder:text-[#52525B]"
                  />
                </label>
                <button
                  type="button"
                  disabled={pastedText.trim().length < 40}
                  onClick={() => analyze(pastedText, "o texto colado")}
                  className="btn-profile font-display mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full py-3 text-base font-bold disabled:opacity-50"
                >
                  Analisar texto
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-relaxed">
                {error}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pt-3 text-sm text-[#71717A] sm:px-6">
              <p role="status" className="tabular-nums">
                <strong className="font-semibold text-white">{preview.length}</strong>{" "}
                {preview.length === 1 ? "matéria" : "matérias"} ·{" "}
                <strong className="font-semibold text-white">{selectedTopicCount}</strong> de {totalTopicCount}{" "}
                tópicos selecionados
              </p>
              <span className="ml-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => setAllSelected(true)}
                  className="text-xs font-semibold transition hover:text-white"
                  style={{ color: meta.accent }}
                >
                  Selecionar tudo
                </button>
                <button
                  type="button"
                  onClick={() => setAllSelected(false)}
                  className="text-xs font-semibold text-[#71717A] transition hover:text-white"
                >
                  Limpar seleção
                </button>
              </span>
            </div>

            <div className="mt-3 flex-1 space-y-3 overflow-y-auto px-5 pb-4 sm:px-6">
              {preview.map((subject) => {
                const allSelected = subject.topics.length > 0 && subject.topics.every((t) => t.selected);
                const someSelected = subject.topics.some((t) => t.selected);
                return (
                  <section
                    key={subject.id}
                    className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Selecionar todos os tópicos de ${subject.name}`}
                        checked={allSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = someSelected && !allSelected;
                        }}
                        onChange={(e) =>
                          patchSubject(subject.id, {
                            topics: subject.topics.map((t) => ({ ...t, selected: e.target.checked })),
                          })
                        }
                        className="!h-5 !w-5 shrink-0 cursor-pointer !p-0 md:!h-4 md:!w-4"
                        style={{ accentColor: meta.color }}
                      />
                      <input
                        aria-label="Nome da matéria detectada"
                        value={subject.name}
                        onChange={(e) => patchSubject(subject.id, { name: e.target.value })}
                        className="font-display min-w-0 flex-1 !border-transparent !bg-transparent !px-1 !py-1 text-[15px] font-bold text-white hover:!border-white/[0.1]"
                      />
                      <span className="shrink-0 text-xs tabular-nums text-[#71717A]">
                        {subject.topics.filter((t) => t.selected).length}/{subject.topics.length}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remover matéria ${subject.name} da importação`}
                        onClick={() => setPreview((prev) => prev.filter((s) => s.id !== subject.id))}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#71717A] transition hover:bg-white/[0.05] hover:text-red-400"
                      >
                        <Trash2 size={14} aria-hidden />
                      </button>
                    </div>
                    <ul className="mt-1.5 space-y-0.5">
                      {subject.topics.map((topic) => {
                        const alreadyExists = existingTopicKeys.has(
                          `${normalizeKey(subject.name)}::${normalizeKey(topic.name)}`,
                        );
                        return (
                          <li key={topic.id} className="flex items-center gap-2.5 rounded-lg px-1 py-0.5 hover:bg-white/[0.03]">
                            <input
                              type="checkbox"
                              aria-label={`Importar tópico ${topic.name}`}
                              checked={topic.selected}
                              onChange={(e) => patchTopic(subject.id, topic.id, { selected: e.target.checked })}
                              className="!h-5 !w-5 shrink-0 cursor-pointer !p-0 md:!h-4 md:!w-4"
                              style={{ accentColor: meta.color }}
                            />
                            <input
                              aria-label="Nome do tópico detectado"
                              value={topic.name}
                              onChange={(e) => patchTopic(subject.id, topic.id, { name: e.target.value })}
                              className={`min-w-0 flex-1 !border-transparent !bg-transparent !px-1 !py-1 text-sm hover:!border-white/[0.1] ${
                                topic.selected ? "text-zinc-100" : "text-[#52525B] line-through"
                              }`}
                            />
                            {alreadyExists && (
                              <span className="shrink-0 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium text-[#71717A]">
                                já existe
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label={`Remover tópico ${topic.name} da importação`}
                              onClick={() =>
                                patchSubject(subject.id, {
                                  topics: subject.topics.filter((t) => t.id !== topic.id),
                                })
                              }
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#71717A] transition hover:bg-white/[0.05] hover:text-red-400"
                            >
                              <X size={13} aria-hidden />
                            </button>
                          </li>
                        );
                      })}
                      {subject.topics.length === 0 && (
                        <li className="px-1 py-1 text-xs text-[#71717A]">
                          Sem tópicos detectados — a matéria entra vazia no edital.
                        </li>
                      )}
                    </ul>
                  </section>
                );
              })}
              {preview.length === 0 && (
                <p className="py-8 text-center text-sm text-[#71717A]">
                  Todas as matérias foram removidas. Volte e analise de novo.
                </p>
              )}
            </div>

            {error && (
              <p role="alert" className="mx-5 mb-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm sm:mx-6">
                {error}
              </p>
            )}

            <div className="flex gap-2 border-t border-white/[0.06] px-5 py-4 pb-safe sm:px-6">
              <button
                type="button"
                onClick={() => {
                  setStep("source");
                  setError("");
                }}
                className="rounded-full border border-white/[0.1] bg-white/[0.03] px-5 py-3 text-sm font-semibold transition hover:bg-white/[0.06]"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={selectedSubjects.length === 0 || importMutation.isPending}
                onClick={() => {
                  setError("");
                  importMutation.mutate();
                }}
                className="btn-profile font-display flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full px-3 py-3 text-center text-sm font-bold leading-tight disabled:opacity-50 md:text-base"
              >
                {importMutation.isPending ? (
                  <>
                    <Loader2 size={18} aria-hidden className="animate-spin" /> Importando…
                  </>
                ) : (
                  <>
                    <Check size={18} aria-hidden /> Confirmar e Adicionar ao Meu Edital
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
