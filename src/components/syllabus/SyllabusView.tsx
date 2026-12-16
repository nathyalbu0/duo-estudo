import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, FileUp, ListChecks, Plus, Search, Target, Trash2, X } from "lucide-react";
import { api } from "../../services/api";
import { EditalImportModal } from "./PdfImportModal";
import { PROFILES } from "../../lib/profiles";
import { editalProgress } from "../../utils/stats";
import { pct } from "../../utils/format";
import { topicPriorities } from "../../utils/priorityCalculator";
import { type Profile, type State, type SubjectWeight, type Topic } from "../../types";

type Field = "theory" | "rev24" | "rev7" | "rev30";
const CHECKS: Array<{ field: Field; label: string; aria: string }> = [
  { field: "theory", label: "Teoria", aria: "Teoria lida/assistida" },
  { field: "rev24", label: "24h", aria: "Revisão 24h" },
  { field: "rev7", label: "7d", aria: "Revisão 7d" },
  { field: "rev30", label: "30d", aria: "Revisão 30d" },
];

type StatusFilter = "todos" | "pendentes" | "concluidos" | "prioridade";
const FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: "todos", label: "Todos" },
  { id: "pendentes", label: "Pendentes" },
  { id: "concluidos", label: "Concluídos" },
  { id: "prioridade", label: "Alta Prioridade" },
];

const WEIGHTS: SubjectWeight[] = [1, 2, 3];

/** Seletor discreto em pílula do Peso na Prova da disciplina (Peso 1/2/3). */
function WeightSelector({
  subjectName,
  weight,
  color,
  onChange,
}: {
  subjectName: string;
  weight: SubjectWeight;
  color: string;
  onChange: (weight: SubjectWeight) => void;
}) {
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-full border border-white/[0.06] bg-white/[0.03] p-0.5"
      role="group"
      aria-label={`Peso na prova de ${subjectName}`}
      title="Peso desta disciplina na prova — entra no cálculo de prioridade"
    >
      {WEIGHTS.map((w) => {
        const active = weight === w;
        return (
          <button
            key={w}
            type="button"
            aria-pressed={active}
            aria-label={`Definir peso de ${subjectName} como Peso ${w}`}
            onClick={() => {
              if (!active) onChange(w);
            }}
            className={`min-h-9 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-all duration-200 active:scale-95 md:min-h-0 md:px-2 ${
              active ? "text-white" : "text-[#71717A] hover:text-white"
            }`}
            style={active ? { background: color } : undefined}
          >
            Peso {w}
          </button>
        );
      })}
    </span>
  );
}

/** Busca sem acento/caixa: "portugues" acha "Língua Portuguesa". */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function SyllabusView({ state, profile }: { state: State; profile: Profile }) {
  const queryClient = useQueryClient();
  const meta = PROFILES[profile];
  const subjects = state.subjects.filter((s) => s.profile === profile);
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(subjects[0] ? [subjects[0].id] : []));
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("todos");
  const [showNewSubject, setShowNewSubject] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newSubjectWeight, setNewSubjectWeight] = useState<SubjectWeight>(1);
  const [newSubjectError, setNewSubjectError] = useState("");
  const [newTopic, setNewTopic] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  // Lançamento rápido de questões (+ Q) direto na linha do tópico.
  const [quickTopicId, setQuickTopicId] = useState<string | null>(null);
  const [quickQuestions, setQuickQuestions] = useState("");
  const [quickCorrect, setQuickCorrect] = useState("");
  const [quickError, setQuickError] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const toggle = useMutation({
    mutationFn: (args: { topicId: string; field: Field; value: boolean }) => api.toggleTopic(args),
    onMutate: async (args) => {
      await queryClient.cancelQueries({ queryKey: ["state"] });
      const previous = queryClient.getQueryData<State>(["state"]);
      queryClient.setQueryData<State>(["state"], (old) =>
        old
          ? {
              ...old,
              topics: old.topics.map((t) => (t.id === args.topicId ? { ...t, [args.field]: args.value } : t)),
            }
          : old,
      );
      return { previous };
    },
    onError: (_err, _args, context) => {
      if (context?.previous) queryClient.setQueryData(["state"], context.previous);
      setNotice("Não consegui salvar a marcação. Tente de novo.");
    },
    onSettled: invalidate,
  });
  const addSubject = useMutation({
    mutationFn: (args: { name: string; weight: SubjectWeight }) =>
      api.addSubject({ profile, name: args.name, weight: args.weight }),
    onSuccess: (data, args) => {
      setNewSubject("");
      setNewSubjectWeight(1);
      setNewSubjectError("");
      setShowNewSubject(false);
      setOpenIds((prev) => new Set(prev).add(data.id));
      setNotice(
        `Matéria adicionada ao edital com Peso ${args.weight}.` +
          (data.savedLocally && !data.id.startsWith("local")
            ? " O peso ficou salvo neste aparelho até a coluna weight existir no Supabase."
            : ""),
      );
    },
    onError: () => setNewSubjectError("Não consegui adicionar agora. Verifique a conexão e tente de novo."),
    onSettled: invalidate,
  });
  const deleteSubject = useMutation({
    mutationFn: (subjectId: string) => api.deleteSubject({ subjectId }),
    onSettled: invalidate,
  });
  const setWeight = useMutation({
    mutationFn: (args: { subjectId: string; subjectName: string; weight: SubjectWeight }) =>
      api.setSubjectWeight({ subjectId: args.subjectId, weight: args.weight }),
    onMutate: async (args) => {
      await queryClient.cancelQueries({ queryKey: ["state"] });
      const previous = queryClient.getQueryData<State>(["state"]);
      queryClient.setQueryData<State>(["state"], (old) =>
        old
          ? {
              ...old,
              subjects: old.subjects.map((sub) =>
                sub.id === args.subjectId ? { ...sub, weight: args.weight } : sub,
              ),
            }
          : old,
      );
      return { previous };
    },
    onSuccess: (data, args) =>
      setNotice(
        `Peso ${args.weight} definido para ${args.subjectName}.` +
          (data.savedLocally
            ? " Salvo neste aparelho até a coluna weight existir no Supabase."
            : ""),
      ),
    onError: (_err, _args, context) => {
      if (context?.previous) queryClient.setQueryData(["state"], context.previous);
      setNotice("Não consegui salvar o peso agora. Tente de novo.");
    },
    onSettled: invalidate,
  });
  const addTopic = useMutation({
    mutationFn: (args: { subjectId: string; name: string; weight: SubjectWeight }) => api.addTopic(args),
    onSuccess: (_data, args) => setNewTopic((prev) => ({ ...prev, [args.subjectId]: "" })),
    onError: () => setNotice("Não consegui adicionar o tópico agora. Tente de novo."),
    onSettled: invalidate,
  });
  const deleteTopic = useMutation({
    mutationFn: (topicId: string) => api.deleteTopic({ topicId }),
    onSettled: invalidate,
  });
  const quickAdd = useMutation({
    mutationFn: (args: { subjectName: string; topic: Topic; questions: number; correct: number }) =>
      api.saveSession({
        profile,
        subjectName: args.subjectName,
        topicId: args.topic.id,
        topicName: args.topic.name,
        category: "Questões",
        minutes: 0,
        questions: args.questions,
        correct: args.correct,
        notes: "",
        source: "manual",
      }),
    onSuccess: (_data, args) => {
      setQuickTopicId(null);
      setQuickQuestions("");
      setQuickCorrect("");
      setQuickError("");
      setNotice(`${args.correct}/${args.questions} questões lançadas em “${args.topic.name}”.`);
    },
    onError: () => setQuickError("Não consegui lançar agora. Verifique a conexão e tente de novo."),
    onSettled: invalidate,
  });

  const topicsOf = (subjectId: string): Topic[] => state.topics.filter((t) => t.subjectId === subjectId);
  const allTopics = state.topics.filter((t) => t.profile === profile);
  const overallPct = editalProgress(state, profile);
  const theoryDone = allTopics.filter((t) => t.theory).length;

  // Busca + filtro de status: matéria que casa pelo nome mostra todos os
  // tópicos dela; senão, só os tópicos que casam. Concluído = teoria marcada.
  // Score de prioridade (Peso × Acerto × Revisão) de cada tópico do perfil.
  const priorityByTopic = new Map(topicPriorities(state, profile).map((p) => [p.topic.id, p]));

  const q = normalize(query);
  const filtering = q !== "" || filter !== "todos";
  const statusMatch = (t: Topic) =>
    filter === "todos" ||
    (filter === "concluidos"
      ? t.theory
      : filter === "pendentes"
        ? !t.theory
        : (priorityByTopic.get(t.id)?.critical ?? false));
  const visible = subjects
    .map((subject) => {
      const topics = topicsOf(subject.id);
      const subjectMatches = q === "" || normalize(subject.name).includes(q);
      const matched = topics.filter(
        (t) => (subjectMatches || normalize(t.name).includes(q)) && statusMatch(t),
      );
      // Alta Prioridade: tópicos do mais urgente ao menos urgente.
      const visibleTopics =
        filter === "prioridade"
          ? [...matched].sort(
              (a, b) => (priorityByTopic.get(b.id)?.score ?? 0) - (priorityByTopic.get(a.id)?.score ?? 0),
            )
          : matched;
      const show = visibleTopics.length > 0 || (topics.length === 0 && subjectMatches && filter === "todos");
      const topScore = visibleTopics.reduce(
        (max, t) => Math.max(max, priorityByTopic.get(t.id)?.score ?? 0),
        0,
      );
      return { subject, topics, visibleTopics, show, topScore };
    })
    .filter((entry) => entry.show)
    // Alta Prioridade: disciplinas com o tópico mais urgente primeiro.
    .sort((a, b) => (filter === "prioridade" ? b.topScore - a.topScore : 0));

  // Ao buscar/filtrar, abre os acordeões com resultado para a pessoa ver os
  // tópicos na hora (depois ela pode recolher manualmente).
  const visibleIdsKey = visible.map((entry) => entry.subject.id).join("|");
  useEffect(() => {
    if (!filtering) return;
    setOpenIds(new Set(visibleIdsKey ? visibleIdsKey.split("|") : []));
    // Só reage à mudança de busca/filtro, não a cada marcação de tópico.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filter]);

  const toggleOpen = (subjectId: string) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(subjectId)) next.delete(subjectId);
      else next.add(subjectId);
      return next;
    });

  const openQuick = (topicId: string) => {
    setQuickTopicId((prev) => (prev === topicId ? null : topicId));
    setQuickQuestions("");
    setQuickCorrect("");
    setQuickError("");
  };

  const submitQuick = (subjectName: string, topic: Topic) => {
    const questions = Number(quickQuestions);
    const correct = quickCorrect.trim() === "" ? 0 : Number(quickCorrect);
    if (!Number.isInteger(questions) || questions < 1) {
      setQuickError("Informe quantas questões você fez (pelo menos 1).");
      return;
    }
    if (!Number.isInteger(correct) || correct < 0 || correct > questions) {
      setQuickError("Os acertos precisam ser um número entre 0 e o total de questões.");
      return;
    }
    setQuickError("");
    quickAdd.mutate({ subjectName, topic, questions, correct });
  };

  const focusNewTopic = (subjectId: string) => {
    setOpenIds((prev) => new Set(prev).add(subjectId));
    window.setTimeout(() => {
      document.getElementById(`novo-topico-${encodeURIComponent(subjectId)}`)?.focus();
    }, 60);
  };

  return (
    <div className="space-y-4">
      {/* Barra superior: título do edital, % geral, busca, filtros e nova matéria. */}
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-[#111114] p-4 sm:p-5">
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold leading-tight tracking-tight text-white">
              Meu Edital
            </h2>
            <p className="mt-1 text-sm text-[#71717A]">
              {profile === "nathaly" && (
                <span className="block">
                  DPDF 21/02/2027 · CONFEF Assistente 07/03/2027 · TJDFT no radar
                </span>
              )}
              <span className="tabular-nums">
                {theoryDone}/{allTopics.length} tópicos com teoria concluída
              </span>
            </p>
          </div>
          <div className="w-24 shrink-0 text-right md:w-auto">
            <p
              className="font-display text-3xl font-bold leading-none tabular-nums tracking-tight"
              style={{ color: meta.accent }}
              aria-label={`${overallPct}% do edital concluído`}
            >
              {overallPct}%
            </p>
            <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-[#71717A]">do edital concluído</p>
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] md:ml-auto md:w-32"
              role="progressbar"
              aria-label="Progresso geral do edital"
              aria-valuenow={overallPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="progress-fill h-full rounded-full"
                style={{
                  width: `${overallPct}%`,
                  background: meta.color,
                  
                }}
              />
            </div>
          </div>
        </div>

        <div className="relative mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              size={16}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A]"
            />
            <input
              type="search"
              aria-label="Buscar matéria ou tópico"
              placeholder="Buscar matéria ou tópico…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="!rounded-full !border-white/[0.06] !bg-white/[0.03] !py-2.5 !pl-9 !pr-10 placeholder:text-[#71717A]"
            />
            {query && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => setQuery("")}
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-white"
              >
                <X size={14} aria-hidden />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex max-w-full flex-wrap rounded-full border border-white/[0.06] bg-white/[0.03] p-1"
              role="group"
              aria-label="Filtrar tópicos por status"
            >
              {FILTERS.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(f.id)}
                    className="min-h-9 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-200 hover:text-white sm:px-3 sm:text-xs"
                    style={
                      active
                        ? {
                            background: meta.color,
                            color: "#fff",
                            
                          }
                        : { color: "#a1a1aa" }
                    }
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 py-2.5 text-sm font-semibold text-zinc-200 transition hover:bg-white/[0.06] hover:text-white lg:min-h-0 lg:flex-none"
            >
              <FileUp size={16} aria-hidden /> <span className="md:hidden">Importar PDF</span><span className="hidden md:inline">Importar Edital (PDF)</span>
            </button>
            <button
              type="button"
              aria-expanded={showNewSubject}
              onClick={() => {
                setShowNewSubject((prev) => !prev);
                setNewSubjectError("");
              }}
              className="btn-profile flex min-h-11 flex-1 items-center justify-center gap-1 rounded-full px-4 py-2.5 text-sm font-semibold lg:min-h-0 lg:flex-none"
            >
              <Plus size={16} strokeWidth={2.5} aria-hidden /> Nova Matéria
            </button>
          </div>
        </div>

        {showNewSubject && (
          <form
            className="rise relative mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newSubject.trim()) {
                setNewSubjectError("Escreva o nome da matéria antes de adicionar.");
                return;
              }
              setNewSubjectError("");
              addSubject.mutate({ name: newSubject.trim(), weight: newSubjectWeight });
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Nome da nova matéria"
                placeholder="Nova matéria do edital…"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                autoFocus
                className="!w-auto min-w-0 flex-1 basis-48 !rounded-full !border-white/[0.06] !bg-white/[0.03] placeholder:text-[#71717A]"
                maxLength={120} required
              />
              <WeightSelector
                subjectName="nova matéria"
                weight={newSubjectWeight}
                color={meta.color}
                onChange={setNewSubjectWeight}
              />
              <button
                type="submit"
                disabled={addSubject.isPending}
                className="btn-profile min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold disabled:opacity-60"
              >
                {addSubject.isPending ? "Adicionando…" : "Adicionar"}
              </button>
            </div>
            {newSubjectError && (
              <p role="alert" className="mt-2 text-xs font-medium text-red-400">
                {newSubjectError}
              </p>
            )}
          </form>
        )}
      </div>

      {notice && (
        <p role="status" className="text-sm text-[#71717A]">
          {notice}
        </p>
      )}

      {showImport && (
        <EditalImportModal
          state={state}
          profile={profile}
          onClose={() => setShowImport(false)}
          onImported={(message, subjectNames) => {
            setNotice(message);
            setOpenIds((prev) => {
              const next = new Set(prev);
              for (const name of subjectNames) next.add(`${profile}::${name}`);
              return next;
            });
          }}
        />
      )}

      {visible.map(({ subject, topics, visibleTopics }) => {
        const checks = topics.reduce(
          (a, t) => a + (t.theory ? 1 : 0) + (t.rev24 ? 1 : 0) + (t.rev7 ? 1 : 0) + (t.rev30 ? 1 : 0),
          0,
        );
        const progress = pct(checks, topics.length * 4);
        const doneTopics = topics.filter((t) => t.theory).length;
        const doneQ = topics.reduce((a, t) => a + t.questionsDone, 0);
        const correctQ = topics.reduce((a, t) => a + t.questionsCorrect, 0);
        const open = openIds.has(subject.id);
        return (
          <section
            key={subject.id}
            className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#111114] transition-colors duration-300 hover:border-white/[0.12]"
          >
            {/* Cabeçalho da disciplina, com a barra contínua de 3px na base. */}
            <div className="relative">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-2 p-4 pb-5 sm:p-5 sm:pb-6">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-label={`${open ? "Recolher" : "Expandir"} matéria ${subject.name}`}
                  onClick={() => toggleOpen(subject.id)}
                  className="flex min-w-0 flex-1 basis-48 items-center gap-2.5 text-left"
                >
                  <ChevronDown
                    size={18}
                    aria-hidden
                    className={`shrink-0 text-[#71717A] transition-transform duration-300 ${open ? "rotate-180" : ""}`}
                    style={open ? { color: meta.accent } : undefined}
                  />
                  <span className="font-display min-w-0 text-base font-bold leading-snug text-white">
                    {subject.name}
                  </span>
                  <span
                    className="font-display shrink-0 text-sm font-bold tabular-nums"
                    style={{ color: meta.accent }}
                  >
                    {progress}%
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#71717A]"
                    title="Tópicos com a teoria concluída"
                  >
                    <ListChecks size={12} style={{ color: meta.accent }} aria-hidden />
                    <strong className="font-semibold text-white">
                      {doneTopics}/{topics.length}
                    </strong>
                    tópicos
                  </span>
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#71717A]"
                    style={
                      doneQ > 0
                        ? { borderColor: `${meta.color}55`, background: meta.soft }
                        : { borderColor: "rgba(255,255,255,0.06)", background: "rgba(255,255,255,0.03)" }
                    }
                    title={
                      doneQ > 0
                        ? `${correctQ} acertos em ${doneQ} questões nesta matéria`
                        : "Nenhuma questão lançada nesta matéria ainda"
                    }
                  >
                    <Target size={12} style={{ color: meta.accent }} aria-hidden />
                    {doneQ > 0 ? (
                      <>
                        <strong className="font-semibold text-white">{pct(correctQ, doneQ)}%</strong>
                        acerto
                      </>
                    ) : (
                      "sem questões"
                    )}
                  </span>
                  <WeightSelector
                    subjectName={subject.name}
                    weight={subject.weight}
                    color={meta.color}
                    onChange={(weight) =>
                      setWeight.mutate({ subjectId: subject.id, subjectName: subject.name, weight })
                    }
                  />
                  <button
                    type="button"
                    aria-label={`Adicionar tópico em ${subject.name}`}
                    onClick={() => focusNewTopic(subject.id)}
                    className="flex min-h-9 items-center gap-0.5 rounded-full border border-white/[0.06] bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-zinc-300 transition-all duration-200 hover:text-white active:scale-95 md:min-h-0"
                    style={{ boxShadow: `inset 0 0 0 1px transparent` }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = `${meta.color}66`;
                      e.currentTarget.style.color = meta.accent;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = "";
                      e.currentTarget.style.color = "";
                    }}
                  >
                    <Plus size={12} strokeWidth={2.5} aria-hidden /> Tópico
                  </button>
                  <button
                    type="button"
                    aria-label={`Excluir matéria ${subject.name}`}
                    onClick={() => deleteSubject.mutate(subject.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] transition hover:bg-white/[0.05] hover:text-red-400"
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                </div>
              </div>
              <div
                className="absolute inset-x-0 bottom-0 h-[3px] bg-white/[0.05]"
                role="progressbar"
                aria-label={`Progresso de ${subject.name}`}
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="progress-fill h-full rounded-r-full"
                  style={{
                    width: `${progress}%`,
                    background: meta.color,
                    
                  }}
                />
              </div>
            </div>

            {open && (
              <div className="px-4 pb-4 pt-1 sm:px-5 sm:pb-5">
                <div className="mb-1 hidden grid-cols-[minmax(0,1fr)_repeat(4,64px)_176px] items-center gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#71717A] md:grid">
                  <span>Tópico</span>
                  {CHECKS.map((c) => (
                    <span key={c.field} className="text-center">
                      {c.field === "theory" ? "Teoria" : `Rev. ${c.label}`}
                    </span>
                  ))}
                  <span className="text-right">Questões</span>
                </div>
                <ul className="divide-y divide-white/[0.05]">
                  {visibleTopics.map((topic) => {
                    const quickOpen = quickTopicId === topic.id;
                    return (
                      <li key={topic.id} className="py-3">
                        <div className="grid items-center gap-2.5 md:grid-cols-[minmax(0,1fr)_repeat(4,64px)_176px] md:gap-2">
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium leading-snug ${
                                topic.rev30 ? "text-[#71717A] line-through" : "text-zinc-100"
                              }`}
                            >
                              {topic.name}
                            </p>
                            {priorityByTopic.get(topic.id)?.tag && (
                              <span
                                className="mt-1 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                                style={
                                  priorityByTopic.get(topic.id)?.review
                                    ? {
                                        borderColor: "rgba(245,158,11,0.4)",
                                        background: "rgba(245,158,11,0.1)",
                                        color: "#FBBF24",
                                      }
                                    : {
                                        borderColor: `${meta.color}55`,
                                        background: meta.soft,
                                        color: meta.accent,
                                      }
                                }
                              >
                                <span
                                  aria-hidden
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{
                                    background: priorityByTopic.get(topic.id)?.review ? "#F59E0B" : meta.color,
                                  }}
                                />
                                {priorityByTopic.get(topic.id)?.tag}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-1.5 max-md:col-span-full md:contents">
                            {CHECKS.map((c) => {
                              const checked = topic[c.field];
                              return (
                                <button
                                  key={c.field}
                                  type="button"
                                  aria-pressed={checked}
                                  aria-label={`${c.aria} de ${topic.name}: ${checked ? "marcada" : "não marcada"}`}
                                  title={`${c.aria} — toque para ${checked ? "desmarcar" : "marcar"}`}
                                  onClick={() =>
                                    toggle.mutate({ topicId: topic.id, field: c.field, value: !checked })
                                  }
                                  className={`flex min-h-9 flex-1 items-center justify-center gap-1 rounded-full border px-2 py-1.5 text-[11px] font-semibold tabular-nums transition-all duration-200 active:scale-95 md:w-full md:flex-none ${
                                    checked
                                      ? "border-transparent text-white"
                                      : "border-white/[0.06] bg-white/[0.03] text-[#71717A] hover:border-white/[0.14] hover:text-zinc-200"
                                  }`}
                                  style={
                                    checked
                                      ? {
                                          background: meta.color,
                                          
                                        }
                                      : undefined
                                  }
                                >
                                  {checked && <Check size={12} strokeWidth={3.5} aria-hidden />}
                                  {c.label}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between gap-2 max-md:col-span-full md:justify-end">
                            <p className="text-sm tabular-nums text-[#71717A]">
                              {topic.questionsDone > 0 ? (
                                <>
                                  <strong className="font-semibold text-white">{topic.questionsCorrect}</strong>/
                                  {topic.questionsDone}
                                  <span className="mx-1 text-zinc-600">•</span>
                                  <span style={{ color: meta.accent }}>
                                    {pct(topic.questionsCorrect, topic.questionsDone)}%
                                  </span>
                                </>
                              ) : (
                                <span className="text-[#71717A]">0 questões</span>
                              )}
                            </p>
                            <span className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                aria-expanded={quickOpen}
                                aria-label={`Lançar questões em ${topic.name}`}
                                title="Lançar questões neste tópico"
                                onClick={() => openQuick(topic.id)}
                                className="flex min-h-9 min-w-14 items-center justify-center gap-0.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-all duration-200 active:scale-95"
                                style={
                                  quickOpen
                                    ? {
                                        background: meta.color,
                                        color: "#fff",
                                        
                                      }
                                    : {
                                        background: meta.soft,
                                        color: meta.accent,
                                        boxShadow: `inset 0 0 0 1px ${meta.color}55`,
                                      }
                                }
                              >
                                <Plus size={12} strokeWidth={3} aria-hidden /> Q
                              </button>
                              <button
                                type="button"
                                aria-label={`Excluir tópico ${topic.name}`}
                                onClick={() => deleteTopic.mutate(topic.id)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#71717A] transition hover:bg-white/[0.05] hover:text-red-400"
                              >
                                <Trash2 size={14} aria-hidden />
                              </button>
                            </span>
                          </div>
                        </div>

                        {quickOpen && (
                          <form
                            className="rise mt-2.5 w-full rounded-2xl border bg-[#17171b] p-3.5 md:ml-auto md:max-w-md"
                            style={{ borderColor: `${meta.color}55` }}
                            onSubmit={(e) => {
                              e.preventDefault();
                              submitQuick(subject.name, topic);
                            }}
                          >
                            <p className="text-xs font-semibold text-white">
                              Lançar questões · <span className="font-medium text-[#71717A]">{topic.name}</span>
                            </p>
                            <div className="mt-2.5 flex flex-wrap items-end gap-2">
                              <label className="min-w-0 flex-1 basis-28 text-xs font-medium text-[#71717A] md:flex-none">
                                Questões feitas
                                <input
                                  aria-label={`Questões feitas em ${topic.name}`}
                                  placeholder="Ex.: 20"
                                  value={quickQuestions}
                                  onChange={(e) => setQuickQuestions(e.target.value)}
                                  autoFocus
                                  className="mt-1 tabular-nums md:!w-24"
                                  min={0} max={10000} step={1} inputMode="numeric"
                                />
                              </label>
                              <label className="min-w-0 flex-1 basis-28 text-xs font-medium text-[#71717A] md:flex-none">
                                Acertos
                                <input
                                  aria-label={`Acertos em ${topic.name}`}
                                  placeholder="Ex.: 16"
                                  value={quickCorrect}
                                  onChange={(e) => setQuickCorrect(e.target.value)}
                                  className="mt-1 tabular-nums md:!w-24"
                                  min={0} max={10000} step={1} inputMode="numeric"
                                />
                              </label>
                              <button
                                type="submit"
                                disabled={quickAdd.isPending}
                                className="btn-profile min-h-11 flex-1 rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60 md:flex-none"
                              >
                                {quickAdd.isPending ? "Lançando…" : "Lançar"}
                              </button>
                              <button
                                type="button"
                                aria-label="Cancelar lançamento de questões"
                                onClick={() => openQuick(topic.id)}
                                className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-full border border-white/[0.06] px-3 py-2 text-sm font-medium text-[#71717A] transition hover:bg-white/[0.05] hover:text-white md:flex-none"
                              >
                                <X size={14} aria-hidden /> Cancelar
                              </button>
                            </div>
                            {quickError && (
                              <p role="alert" className="mt-2 text-xs font-medium text-red-400">
                                {quickError}
                              </p>
                            )}
                          </form>
                        )}
                      </li>
                    );
                  })}
                  {visibleTopics.length === 0 && (
                    <li className="py-3 text-sm text-[#71717A]">Nenhum tópico ainda. Adicione o primeiro abaixo.</li>
                  )}
                </ul>
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = (newTopic[subject.id] ?? "").trim();
                    if (!name) {
                      setNotice("Escreva o nome do tópico antes de adicionar.");
                      return;
                    }
                    addTopic.mutate({ subjectId: subject.id, name, weight: subject.weight });
                  }}
                >
                  <input
                    id={`novo-topico-${encodeURIComponent(subject.id)}`}
                    aria-label={`Novo tópico em ${subject.name}`}
                    placeholder={`Novo tópico em ${subject.name}…`}
                    value={newTopic[subject.id] ?? ""}
                    onChange={(e) => setNewTopic((prev) => ({ ...prev, [subject.id]: e.target.value }))}
                    className="!rounded-full !border-white/[0.06] !bg-white/[0.03] placeholder:text-[#71717A]"
                    maxLength={200} required
                  />
                  <button
                    type="submit"
                    aria-label={`Adicionar tópico em ${subject.name}`}
                    className="btn-profile flex min-h-11 shrink-0 items-center gap-1 rounded-full px-4 text-sm font-semibold"
                  >
                    <Plus size={16} aria-hidden /> Tópico
                  </button>
                </form>
              </div>
            )}
          </section>
        );
      })}

      {visible.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#111114] px-5 py-10 text-center">
          <p className="font-display text-base font-bold text-white">
            {subjects.length === 0 ? "Nenhuma matéria no edital ainda" : "Nada encontrado por aqui"}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#71717A]">
            {subjects.length === 0
              ? "Use o botão “+ Nova Matéria” acima para montar o edital da " + meta.name + "."
              : filter === "concluidos"
                ? "Nenhum tópico com a teoria concluída bate com essa busca."
                : filter === "pendentes"
                  ? "Nenhum tópico pendente bate com essa busca. Tudo em dia por aqui."
                  : filter === "prioridade"
                    ? "Nenhum tópico crítico agora. Defina Peso 2 ou Peso 3 nas disciplinas que mais caem na prova: tópicos delas com acerto abaixo de 70% (ou sem teoria e sem questões) e revisões vencidas aparecem aqui."
                    : "Nenhuma matéria ou tópico bate com essa busca."}
          </p>
          {filtering && subjects.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("todos");
              }}
              className="mt-4 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:bg-white/[0.06] hover:text-white"
            >
              Limpar busca e filtros
            </button>
          )}
        </div>
      )}
    </div>
  );
}
