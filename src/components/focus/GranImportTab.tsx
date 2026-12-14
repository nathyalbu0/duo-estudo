import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, ClipboardPaste, Copy, Download, FileUp, Link2, Upload } from "lucide-react";
import { api } from "../../services/api";
import { GRAN_BOOKMARKLET, parseGranText } from "../../utils/granParser";
import { PROFILES } from "../../lib/profiles";
import { pct } from "../../utils/format";
import { type Profile, type State } from "../../types";

export function GranImportTab({ state, profile }: { state: State; profile: Profile }) {
  const queryClient = useQueryClient();
  const meta = PROFILES[profile];
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const csvRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => parseGranText(text), [text]);
  const totalQ = rows.reduce((a, r) => a + r.questions, 0);
  const totalC = rows.reduce((a, r) => a + r.correct, 0);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const importGran = useMutation({
    mutationFn: () => api.importGran({ profile, rows }),
    onSuccess: (data) => {
      setNotice(
        `${data.imported} ${data.imported === 1 ? "matéria importada" : "matérias importadas"} para ${meta.name}: ${totalQ} questões somadas ao histórico.`,
      );
      setText("");
    },
    onError: () => setNotice("Não consegui importar agora. Tente de novo em instantes."),
    onSettled: invalidate,
  });

  const exportBackup = useMutation({
    mutationFn: () => api.exportData({}),
    onSuccess: ({ json }) => {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `estudos-nathaly-camille-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice("Backup JSON baixado com os dados das duas.");
    },
    onError: () => setNotice("Não consegui gerar o backup agora."),
  });

  const importBackup = useMutation({
    mutationFn: (json: string) => api.importBackup({ json }),
    onSuccess: (data) =>
      setNotice(
        `Backup restaurado: ${data.subjects} matérias, ${data.sessions} sessões e ${data.errors} erros.`,
      ),
    onError: (error) =>
      setNotice(error instanceof Error ? error.message : "Arquivo de backup inválido."),
    onSettled: invalidate,
  });

  const onCsv = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const content = await file.text();
    setText(content);
    setNotice(`Arquivo “${file.name}” lido. Confira a prévia abaixo antes de importar.`);
  };

  const onBackupFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const content = await file.text();
    importBackup.mutate(content);
  };

  const copyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(GRAN_BOOKMARKLET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setNotice("Não consegui copiar automaticamente — selecione o código e copie manualmente.");
    }
  };

  const granSessions = state.sessions.filter((s) => s.profile === profile && s.source === "gran");
  const granTotal = granSessions.reduce((a, s) => a + s.questions, 0);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold">Gran Cursos</h2>
        <p className="mt-1 text-sm leading-relaxed tabular-nums text-[var(--dim)]">
          Cole o relatório do Gran Questões ou importe um CSV.
          {granTotal > 0 ? ` Já são ${granTotal.toLocaleString("pt-BR")} questões importadas do Gran.` : ""}
        </p>
      </div>

      <section className="card card-hover p-5">
        <h3 className="font-display flex items-center gap-2 text-base font-bold">
          <ClipboardPaste size={18} style={{ color: meta.accent }} /> Importador inteligente
        </h3>
        <label className="mt-4 block">
          <span className="mb-1 block text-xs font-medium text-[var(--dim)]">
            Cole aqui o relatório (uma matéria por linha) ou o conteúdo do CSV
          </span>
          <textarea
            aria-label="Relatório do Gran Cursos para importar"
            rows={7}
            placeholder={"Exemplos aceitos:\nDireito do Trabalho 25 questões 21 acertos (84%)\nLíngua Portuguesa; 40; 32\nRaciocínio Lógico, 30, 18, 60%"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="font-mono !text-[13px] leading-relaxed"
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => csvRef.current?.click()}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-[var(--border)] px-5 py-2.5 text-sm font-semibold transition hover:bg-[var(--surface-2)] md:flex-none"
          >
            <FileUp size={16} /> Importar arquivo CSV
          </button>
          <input
            ref={csvRef}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            aria-label="Arquivo CSV do Gran Cursos"
            className="hidden"
            onChange={onCsv}
          />
          {text && (
            <button
              type="button"
              onClick={() => setText("")}
              className="rounded-full px-4 py-2.5 text-sm font-medium text-[var(--dim)] transition hover:text-white"
            >
              Limpar
            </button>
          )}
        </div>

        {text.trim() && rows.length === 0 && (
          <p className="mt-4 rounded-xl bg-[var(--surface-2)] p-4 text-sm text-[var(--dim)]">
            Ainda não reconheci matérias nesse texto. Confira se cada linha traz o nome da matéria e os números de
            questões/acertos, como nos exemplos.
          </p>
        )}

        {rows.length > 0 && (
          <div className="rise mt-5">
            <h4 className="text-sm font-semibold tabular-nums">
              Prévia da importação · {rows.length} {rows.length === 1 ? "matéria" : "matérias"} · {totalQ} questões ·{" "}
              {pct(totalC, totalQ)}% de acerto
            </h4>
            <ul className="mt-3 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
              {rows.map((row) => (
                <li key={row.subject} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{row.subject}</span>
                  <span className="tabular-nums text-[var(--dim)]">
                    {row.correct}/{row.questions} questões
                  </span>
                  <span className="font-display w-12 text-right font-bold tabular-nums" style={{ color: meta.accent }}>
                    {pct(row.correct, row.questions)}%
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled={importGran.isPending}
              onClick={() => importGran.mutate()}
              className="btn-profile font-display mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-6 py-2.5 font-bold disabled:opacity-50 md:w-auto"
            >
              <Upload size={16} />
              {importGran.isPending ? "Importando…" : `Somar ao histórico de ${meta.name}`}
            </button>
          </div>
        )}
      </section>

      <section className="card card-hover p-5">
        <h3 className="font-display flex items-center gap-2 text-base font-bold">
          <Bookmark size={18} style={{ color: meta.accent }} /> Bookmarklet: extrair direto da página do Gran
        </h3>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--dim)]">
          <li>Copie o código abaixo e crie um favorito no navegador com esse código no campo de endereço (URL).</li>
          <li>Abra seu painel de desempenho no Gran Questões e clique no favorito.</li>
          <li>Ele copia as linhas de desempenho; volte aqui e cole no importador acima.</li>
        </ol>
        <div className="mt-4 flex items-start gap-2">
          <code className="min-w-0 flex-1 break-all rounded-xl bg-[var(--surface-2)] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
            {GRAN_BOOKMARKLET}
          </code>
          <button
            type="button"
            onClick={copyBookmarklet}
            aria-label="Copiar código do bookmarklet"
            className="btn-profile flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[var(--dim)]">
          <Link2 size={14} className="mt-0.5 shrink-0" />
          Os dados das duas ficam salvos e compartilhados nesta plataforma (as duas veem o mesmo painel, de qualquer
          aparelho). O backup em JSON abaixo serve para guardar uma cópia ou migrar os dados quando quiserem.
        </p>
      </section>

      <section className="card card-hover p-5">
        <h3 className="font-display text-base font-bold">Backup em JSON</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Exporta editais, sessões, caderno de erros e meta das duas. Importar um backup substitui os dados atuais.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={exportBackup.isPending}
            onClick={() => exportBackup.mutate()}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black transition hover:opacity-90 disabled:opacity-50 md:flex-none"
          >
            <Download size={16} /> Exportar backup
          </button>
          <button
            type="button"
            disabled={importBackup.isPending}
            onClick={() => backupRef.current?.click()}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-[var(--border)] px-5 py-2.5 text-sm font-semibold transition hover:bg-[var(--surface-2)] disabled:opacity-50 md:flex-none"
          >
            <Upload size={16} /> {importBackup.isPending ? "Restaurando…" : "Importar backup"}
          </button>
          <input
            ref={backupRef}
            type="file"
            accept=".json,application/json"
            aria-label="Arquivo de backup JSON"
            className="hidden"
            onChange={onBackupFile}
          />
        </div>
      </section>

      {notice && (
        <p role="status" className="card p-4 text-sm tabular-nums">
          {notice}
        </p>
      )}
    </div>
  );
}
