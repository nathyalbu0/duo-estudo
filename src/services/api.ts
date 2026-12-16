import { EMPTY_COUNTDOWNS, PROFILES } from "../lib/profiles";
import { supabase } from "../lib/supabase";
import type {
  ErrorNote,
  ExamCountdown,
  MockExam,
  Profile,
  Session,
  State,
  Subject,
  SubjectWeight,
  Topic,
} from "../types";
import {
  BASE_COMMON_EXTRA_TOPICS,
  BASE_COMMON_MARKER,
  BASE_COMMON_SUBJECTS,
  DPDF_APPLIED_MARKER,
  DPDF_EXAM,
  DPDF_OFF_SYLLABUS_SUBJECTS,
  DPDF_OFF_SYLLABUS_SUFFIX,
  DPDF_SUBJECTS,
  DPDF_SUBJECT_RENAMES,
} from "../utils/dpdfPlan";
import { SEED_SYLLABUS as SEED } from "../utils/seedData";

/**
 * Camada de dados da plataforma sobre o Supabase (auth + Postgres + Realtime).
 *
 * Tabelas reais do projeto:
 *  - profiles        (id uuid, name, theme_color, target_exam, exam_date)
 *                     — target_exam/exam_date são a contagem regressiva para
 *                     a prova; exam_date também fica espelhada em
 *                     localStorage (duo-exam-countdown-v1), então funciona
 *                     mesmo se a coluna ainda não existir no projeto.
 *  - syllabus_topics (id, user_id, subject, topic, theory_done, rev_24h,
 *                     rev_7d, rev_30d, questions_done, questions_correct,
 *                     weight, created_at) — `weight` é o Peso na Prova da
 *                     disciplina (1/2/3), igual em todas as linhas dela; se a
 *                     coluna ainda não existir, o peso fica em localStorage
 *                     (duo-subject-weights-v1) e é mesclado na leitura.
 *  - study_sessions  (id, user_id, subject, topic, category, duration_minutes,
 *                     questions_done, questions_correct, notes, created_at)
 *  - error_notebook  (id, user_id, subject, statement, error_reason,
 *                     correct_answer, mastered, created_at)
 *  - duo_settings    (id, weekly_goal_hours)
 *  - mock_exams      (simulados: user_id, name, bank, exam_date,
 *                     objective_score/max, essay_score/max,
 *                     duration_minutes, notes, created_at) — se a tabela
 *                     ainda não existir ou o preview bloquear a rede, os
 *                     simulados ficam em localStorage e são mesclados na
 *                     leitura, sem perder nenhum registro.
 *
 * As matérias do edital são derivadas do campo `subject` de syllabus_topics
 * (matéria sem tópicos vira uma linha com topic = ""). study_sessions não tem
 * coluna de incentivo nem de origem: a origem Gran é reconhecida pela nota
 * "Importado do Gran Cursos" e o contador de incentivos do feed é gravado na
 * própria linha da sessão (marcador [[duo-cheers:N]] ao fim da nota, removido
 * da exibição), então curtir atualiza a outra tela via Realtime. Se uma
 * coluna `cheers` for criada na tabela, ela passa a ser usada automaticamente.
 */

// ---------------------------------------------------------------------------
// Edital inicial (semeado uma única vez por usuária, tudo editável depois)

const GRAN_NOTE = "Importado do Gran Cursos";

/** Contador de incentivos gravado na nota da sessão (sem coluna própria). */
const CHEERS_MARKER = /\[\[duo-cheers:(\d+)\]\]/;
function splitCheers(notes: string): { clean: string; cheers: number | null } {
  const match = notes.match(CHEERS_MARKER);
  return {
    clean: notes.replace(CHEERS_MARKER, "").trim(),
    cheers: match?.[1] ? Number(match[1]) : null,
  };
}
function withCheers(notes: string, cheers: number): string {
  const { clean } = splitCheers(notes);
  if (cheers <= 0) return clean;
  return clean ? `${clean}\n[[duo-cheers:${cheers}]]` : `[[duo-cheers:${cheers}]]`;
}

// ---------------------------------------------------------------------------
// Sessão / perfis
// ---------------------------------------------------------------------------
interface AuthUser {
  id: string;
  email: string;
}

let currentUser: AuthUser | null = null;
let selfProfile: Profile | null = null;
const userIdByProfile = new Map<Profile, string>();
const profileByUserId = new Map<string, Profile>();
let cheersColumnKnown = false;

// ---------------------------------------------------------------------------
// Modo local temporário (fallback de preview sem acesso externo)
// ---------------------------------------------------------------------------
// Se o signInWithPassword falhar por rede/CORS ("Failed to fetch"), a usuária
// entra no perfil correspondente ao e-mail digitado e a plataforma passa a
// ler/gravar no localStorage deste aparelho, até o deploy (Vercel) conseguir
// falar com o Supabase. Assim que o Supabase volta a responder, a sessão
// local é descartada e o login real volta a ser exigido.
let localMode = false;
const LOCAL_SESSION_KEY = "duo-local-session-v1";
const LOCAL_STATE_KEY = "duo-local-state-v1";
export const LOCAL_FALLBACK_NOTICE = "Preview sem acesso externo — usando modo local temporário";

interface LocalSession {
  email: string;
  profile: Profile;
  since: string;
}

function readLocalSession(): LocalSession | null {
  const session = lsRead<LocalSession | null>(LOCAL_SESSION_KEY, null);
  return session && (session.profile === "nathaly" || session.profile === "camille") ? session : null;
}

function clearLocalSession() {
  try {
    window.localStorage.removeItem(LOCAL_SESSION_KEY);
  } catch {
    // aparelho sem localStorage disponível: nada a limpar
  }
}

function normalizeIdentityText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Sinal forte de identidade no e-mail de login. Quando existe, ele manda na
 * detecção do perfil: uma linha antiga/duplicada em `profiles` (outro uuid
 * com o nome dela) nunca pode virar a Nathaly em Camille — era assim que a
 * aba "Meu Plano" (só da Nathaly) sumia para ela.
 */
function profileSignalFromEmail(email: string): Profile | null {
  const e = normalizeIdentityText(email);
  if (e.includes("nathaly") || e.includes("nathalia")) return "nathaly";
  if (e.includes("camille") || e.includes("camila")) return "camille";
  return null;
}

function profileFromEmail(email: string): Profile {
  return profileSignalFromEmail(email) ?? "nathaly";
}

/** Erro de rede/CORS do ambiente de preview (fetch nem chega ao Supabase). */
function isNetworkError(message: string, name?: string, status?: number): boolean {
  const m = message.toLowerCase();
  return (
    status === 0 ||
    name === "AuthRetryableFetchError" ||
    m.includes("failed to fetch") ||
    m.includes("load failed") ||
    m.includes("networkerror") ||
    m.includes("network request failed") ||
    m.includes("fetch failed") ||
    m.includes("network")
  );
}

function seedLocalState(): State {
  const subjects: Subject[] = [];
  const topics: Topic[] = [];
  for (const profile of ["nathaly", "camille"] as Profile[]) {
    for (const [name, topicNames, weight] of SEED[profile]) {
      const sid = subjectId(profile, name);
      subjects.push({ id: sid, profile, name, sort: subjects.length, weight: clampWeight(weight ?? 1) });
      for (const topicName of topicNames) {
        topics.push({
          id: `local-topic-${topics.length + 1}`,
          subjectId: sid,
          profile,
          name: topicName,
          theory: false,
          rev24: false,
          rev7: false,
          rev30: false,
          theoryAt: null,
          questionsDone: 0,
          questionsCorrect: 0,
          sort: topics.length,
        });
      }
    }
  }
  return {
    subjects,
    topics,
    sessions: [],
    errors: [],
    mockExams: [],
    weeklyGoalHours: 20,
    examCountdowns: readLocalCountdowns(),
  };
}

function readLocalState(): State {
  const stored = lsRead<State | null>(LOCAL_STATE_KEY, null);
  if (
    stored &&
    Array.isArray(stored.subjects) &&
    Array.isArray(stored.topics) &&
    Array.isArray(stored.sessions) &&
    Array.isArray(stored.errors)
  ) {
    return {
      ...stored,
      subjects: sortSubjectsForDisplay(
        stored.subjects.map((s) => ({ ...s, weight: clampWeight(s.weight) })),
      ),
      mockExams: Array.isArray(stored.mockExams) ? stored.mockExams : [],
      weeklyGoalHours: stored.weeklyGoalHours > 0 ? stored.weeklyGoalHours : 20,
      examCountdowns: mergeCountdowns(stored.examCountdowns, readLocalCountdowns()),
    };
  }
  const seeded = seedLocalState();
  lsWrite(LOCAL_STATE_KEY, seeded);
  return seeded;
}

function writeLocalState(state: State) {
  lsWrite(LOCAL_STATE_KEY, state);
}

function activateLocalMode(email: string, profile: Profile) {
  localMode = true;
  currentUser = null;
  selfProfile = profile;
  lsWrite(LOCAL_SESSION_KEY, { email, profile, since: new Date().toISOString() } satisfies LocalSession);
  readLocalState(); // garante o edital inicial local das duas
}

export function isLocalMode(): boolean {
  return localMode;
}

function registerProfile(userId: string, profile: Profile, force = false) {
  const existing = userIdByProfile.get(profile);
  // Linha duplicada/antiga do mesmo perfil não rouba o lugar da conta atual:
  // sem `force`, ela é ignorada; com `force` (a própria usuária logada), a
  // conta atual assume e o uuid antigo deixa de mapear para o perfil.
  if (existing && existing !== userId && !force) return;
  if (existing && existing !== userId) profileByUserId.delete(existing);
  userIdByProfile.set(profile, userId);
  profileByUserId.set(userId, profile);
}

function profileKeyFromRow(row: Record<string, unknown>): Profile | null {
  const name = normalizeIdentityText(String(row.name ?? ""));
  const isNathaly = name.includes("nathaly") || name.includes("nathalia");
  const isCamille = name.includes("camille") || name.includes("camila");
  if (isNathaly && !isCamille) return "nathaly";
  if (isCamille && !isNathaly) return "camille";
  if (typeof row.email === "string") {
    const fromEmail = profileSignalFromEmail(row.email);
    if (fromEmail) return fromEmail;
  }
  const color = normalizeIdentityText(String(row.theme_color ?? ""));
  const violet =
    color.includes("8b5cf6") ||
    color.includes("a78bfa") ||
    color.includes("c4a6e8") ||
    color.includes("7c3aed") ||
    color.includes("violet") ||
    color.includes("roxo") ||
    color.includes("lilas") ||
    color.includes("purple");
  const blue =
    color.includes("2563eb") ||
    color.includes("3b82f6") ||
    color.includes("60a5fa") ||
    color.includes("azul") ||
    color.includes("blue") ||
    color.includes("royal");
  if (violet && !blue) return "nathaly";
  if (blue && !violet) return "camille";
  return null;
}

async function loadProfileRows(): Promise<Array<Record<string, unknown>>> {
  const { data, error } = await supabase.from("profiles").select("*");
  if (error || !data) return [];
  return data as Array<Record<string, unknown>>;
}

function applyProfileRows(rows: Array<Record<string, unknown>>) {
  // A linha da própria usuária logada entra primeiro, para uma linha
  // duplicada/antiga do mesmo perfil nunca ocupar o lugar dela.
  const ordered = [...rows].sort((a, b) =>
    a.id === currentUser?.id ? -1 : b.id === currentUser?.id ? 1 : 0,
  );
  for (const row of ordered) {
    const key = profileKeyFromRow(row);
    if (key && typeof row.id === "string") {
      registerProfile(row.id, key, row.id === currentUser?.id);
    }
  }
}

/**
 * Resolve quem é a usuária logada pela tabela profiles (nome/cor) e monta o
 * mapa perfil <-> user_id das duas. Se ainda não houver linha em profiles,
 * cria uma a partir do e-mail para a plataforma funcionar desde o 1º login.
 */
async function resolveSelf(user: AuthUser): Promise<Profile> {
  currentUser = user;
  const rows = await loadProfileRows();
  applyProfileRows(rows);
  const ownRow = rows.find((row) => row.id === user.id) ?? null;
  const rowKey = ownRow ? profileKeyFromRow(ownRow) : null;
  const emailSignal = profileSignalFromEmail(user.email);
  let derived: Profile;
  if (emailSignal) {
    // O e-mail de login é a identidade mais confiável: mesmo que a linha em
    // `profiles` esteja com nome/cor trocados ou exista uma linha duplicada
    // antiga com o nome dela, a Nathaly entra como Nathaly (e vice-versa).
    derived = emailSignal;
  } else if (rowKey) {
    derived = rowKey;
  } else {
    // E-mail genérico e sem linha própria reconhecível: nunca atribuir
    // Camille só porque uma linha antiga/duplicada ocupa o lugar da
    // Nathaly — era isso que escondia o "Meu Plano" dela. A conta
    // autenticada assume como Nathaly e a linha duplicada é ignorada
    // (registerProfile com force); a Camille entra pelo e-mail dela ou
    // pela linha própria reconhecível em `profiles`.
    derived = "nathaly";
  }
  registerProfile(user.id, derived, true);
  selfProfile = derived;
  if (!ownRow || rowKey !== derived) {
    // Cria/repara a própria linha sem tocar em target_exam/exam_date (a
    // contagem regressiva dela não pode ser apagada pela reparação).
    const meta = PROFILES[derived];
    const { error } = await supabase
      .from("profiles")
      .upsert({ id: user.id, name: meta.name, theme_color: meta.color });
    if (error && !ownRow) {
      await supabase
        .from("profiles")
        .upsert({ id: user.id, name: meta.name, theme_color: meta.color, target_exam: meta.focus })
        .then(
          () => undefined,
          () => undefined,
        );
    }
  }
  return derived;
}

export interface SignInResult {
  profile: Profile;
  /** true quando entrou pelo fallback local (preview sem acesso externo). */
  localFallback: boolean;
}

export async function getActiveSession(): Promise<{
  user: AuthUser | null;
  profile: Profile;
  localFallback: boolean;
} | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (user) {
      localMode = false;
      clearLocalSession();
      const authUser = { id: user.id, email: user.email ?? "" };
      const profile = await resolveSelf(authUser);
      return { user: authUser, profile, localFallback: false };
    }
  } catch {
    // Sem rede para restaurar a sessão: cai para a checagem do modo local.
  }
  const local = readLocalSession();
  if (!local) return null;
  // Se o Supabase voltou a responder, o modo local acabou: descarta a sessão
  // local e exige o login real (os dados locais ficam guardados no aparelho).
  let reachable = true;
  try {
    const { error } = await supabase.from("profiles").select("id").limit(1);
    if (error && isNetworkError(error.message)) reachable = false;
  } catch (err) {
    if (isNetworkError(err instanceof Error ? err.message : "")) reachable = false;
  }
  if (reachable) {
    clearLocalSession();
    return null;
  }
  activateLocalMode(local.email, local.profile);
  return { user: null, profile: local.profile, localFallback: true };
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  let result: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>;
  try {
    result = await supabase.auth.signInWithPassword({ email, password });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (isNetworkError(message, err instanceof Error ? err.name : undefined)) {
      const profile = profileFromEmail(email);
      activateLocalMode(email, profile);
      return { profile, localFallback: true };
    }
    throw new Error(message);
  }
  const { data, error } = result;
  if (error || !data.user) {
    const message = error?.message ?? "";
    // Rede/CORS do preview: entra no perfil do e-mail digitado, em modo local.
    if (error && isNetworkError(message, error.name, error.status)) {
      const profile = profileFromEmail(email);
      activateLocalMode(email, profile);
      return { profile, localFallback: true };
    }
    throw new Error(friendlyAuthError(message));
  }
  localMode = false;
  clearLocalSession();
  const profile = await resolveSelf({ id: data.user.id, email: data.user.email ?? email });
  return { profile, localFallback: false };
}

export async function signOut(): Promise<void> {
  const wasLocal = localMode;
  localMode = false;
  clearLocalSession();
  currentUser = null;
  selfProfile = null;
  userIdByProfile.clear();
  profileByUserId.clear();
  const signOutPromise = supabase.auth.signOut().catch(() => undefined);
  if (!wasLocal) await signOutPromise;
}

export function onAuthChange(callback: (signedIn: boolean) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") callback(false);
    if (event === "SIGNED_IN") callback(true);
  });
  return () => data.subscription.unsubscribe();
}

/**
 * Diagnóstico real do login: a mensagem exibida no modal sempre carrega o
 * `error.message` devolvido pelo Supabase (com uma tradução curta antes,
 * quando o erro é conhecido). Erro de rede não passa por aqui — ele ativa
 * o modo local temporário em signIn.
 */
function friendlyAuthError(message: string): string {
  if (!message) return "Não consegui entrar agora. Confira e-mail e senha e tente de novo.";
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) {
    return `E-mail ou senha incorretos. Confira e tente de novo. (Supabase: ${message})`;
  }
  if (m.includes("email not confirmed")) {
    return `Este e-mail ainda não foi confirmado no Supabase. Confirme pelo link enviado ou peça para liberar no painel. (Supabase: ${message})`;
  }
  if (m.includes("rate limit") || m.includes("too many")) {
    return `Muitas tentativas seguidas. Espere um minutinho e tente de novo. (Supabase: ${message})`;
  }
  return message;
}

function friendlyError(error: { message?: string; code?: string } | null, fallback: string): Error {
  const message = error?.message ?? "";
  const m = message.toLowerCase();
  if (m.includes("row-level security") || m.includes("permission denied") || error?.code === "42501") {
    return new Error(
      "O Supabase recusou a alteração por permissão (RLS). Se for um dado da outra conta, essa alteração precisa ser feita logada na conta dela.",
    );
  }
  if (m.includes("failed to fetch") || m.includes("network")) {
    return new Error(`Sem conexão com o Supabase agora. Verifique a internet e tente de novo. (${message})`);
  }
  if (m.includes("jwt") || m.includes("session")) {
    return new Error("Sua sessão expirou. Saia e entre de novo para continuar.");
  }
  return new Error(message ? `${fallback} (${message})` : fallback);
}

function userIdFor(profile: Profile): string {
  const id = userIdByProfile.get(profile);
  if (!id) {
    throw new Error(
      `${PROFILES[profile].name} ainda não entrou na plataforma com a conta dela, então ainda não dá para salvar dados no perfil dela.`,
    );
  }
  return id;
}

// ---------------------------------------------------------------------------
// Armazenamento local auxiliar (data da teoria e incentivos, que não têm
// coluna nas tabelas atuais)
// ---------------------------------------------------------------------------
function lsRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function lsWrite(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // aparelho sem localStorage disponível: segue sem o auxiliar
  }
}
// ---------------------------------------------------------------------------
// Contagem regressiva para a prova (target_exam + exam_date em profiles)
// ---------------------------------------------------------------------------
// A data também fica espelhada neste aparelho: se a coluna exam_date ainda
// não existir no Supabase (ou no modo local), a contagem continua funcionando
// e passa a gravar no banco sozinha quando a coluna for criada.
const EXAM_COUNTDOWN_KEY = "duo-exam-countdown-v1";

function normalizeExamDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return match?.[1] ?? null;
}

function sanitizeCountdown(value: unknown): ExamCountdown {
  const row = (value ?? {}) as Record<string, unknown>;
  return {
    targetExam: typeof row.targetExam === "string" ? row.targetExam : "",
    examDate: normalizeExamDate(row.examDate),
  };
}

function readLocalCountdowns(): Record<Profile, ExamCountdown> {
  const stored = lsRead<Record<string, unknown>>(EXAM_COUNTDOWN_KEY, {});
  return {
    nathaly: sanitizeCountdown(stored.nathaly),
    camille: sanitizeCountdown(stored.camille),
  };
}

function rememberLocalCountdown(profile: Profile, countdown: ExamCountdown) {
  const map = readLocalCountdowns();
  map[profile] = countdown;
  lsWrite(EXAM_COUNTDOWN_KEY, map);
}

/** O banco manda quando tem valor; o espelho local cobre coluna ausente. */
function mergeCountdowns(
  primary: Partial<Record<Profile, ExamCountdown>> | undefined,
  fallback: Record<Profile, ExamCountdown>,
): Record<Profile, ExamCountdown> {
  const out = { ...EMPTY_COUNTDOWNS };
  for (const profile of ["nathaly", "camille"] as Profile[]) {
    const main = sanitizeCountdown(primary?.[profile]);
    out[profile] = {
      targetExam: main.targetExam || fallback[profile].targetExam,
      examDate: main.examDate ?? fallback[profile].examDate,
    };
  }
  return out;
}

/** A coluna exam_date ainda não existe em profiles? */
function isMissingExamDateColumn(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const m = (error.message ?? "").toLowerCase();
  return (
    m.includes("exam_date") &&
    (error.code === "PGRST204" ||
      error.code === "42703" ||
      m.includes("column") ||
      m.includes("schema cache") ||
      m.includes("does not exist"))
  );
}

function rememberTheoryAt(topicId: string, value: boolean) {
  const map = lsRead<Record<string, string>>("duo-theory-at", {});
  if (value) map[topicId] = new Date().toISOString();
  else delete map[topicId];
  lsWrite("duo-theory-at", map);
}

// ---------------------------------------------------------------------------
// Peso na Prova da disciplina (coluna `weight` de syllabus_topics)
// ---------------------------------------------------------------------------
// O peso é da disciplina, então vale para todas as linhas dela na tabela.
// Se a coluna `weight` ainda não existir no projeto, a gravação cai para o
// localStorage deste aparelho (chave = "perfil::matéria") e a leitura mescla
// os dois — o seletor funciona igual, e passa a gravar no banco sozinho
// assim que a coluna for criada.
const SUBJECT_WEIGHTS_KEY = "duo-subject-weights-v1";

function clampWeight(value: unknown): SubjectWeight {
  const n = Number(value);
  return n === 3 ? 3 : n === 2 ? 2 : 1;
}

function readLocalWeights(): Record<string, SubjectWeight> {
  const stored = lsRead<Record<string, unknown>>(SUBJECT_WEIGHTS_KEY, {});
  const out: Record<string, SubjectWeight> = {};
  for (const [key, value] of Object.entries(stored)) out[key] = clampWeight(value);
  return out;
}

function rememberLocalWeight(subjectKey: string, weight: SubjectWeight) {
  const map = readLocalWeights();
  map[subjectKey] = weight;
  lsWrite(SUBJECT_WEIGHTS_KEY, map);
}

/** A coluna `weight` ainda não existe em syllabus_topics? */
function isMissingWeightColumn(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const m = (error.message ?? "").toLowerCase();
  return (
    m.includes("weight") &&
    (error.code === "PGRST204" ||
      error.code === "42703" ||
      m.includes("column") ||
      m.includes("schema cache") ||
      m.includes("does not exist"))
  );
}

// ---------------------------------------------------------------------------
// Preparação da conta: edital inicial + meta conjunta
// ---------------------------------------------------------------------------
export async function prepareAccount(): Promise<void> {
  if (!currentUser || localMode) return;
  const { data: topicRows } = await supabase.from("syllabus_topics").select("user_id");
  const counts = new Map<string, number>();
  for (const row of topicRows ?? []) {
    const uid = String((row as Record<string, unknown>).user_id ?? "");
    counts.set(uid, (counts.get(uid) ?? 0) + 1);
  }
  for (const [profile, userId] of userIdByProfile) {
    const flag = `duo-seeded-${userId}`;
    if ((counts.get(userId) ?? 0) > 0) {
      lsWrite(flag, true);
      continue;
    }
    if (lsRead(flag, false)) continue;
    const base = Date.now();
    const rows: Array<Record<string, unknown>> = [];
    let i = 0;
    for (const [subject, topicNames, weight] of SEED[profile]) {
      for (const topic of topicNames) {
        rows.push({
          user_id: userId,
          subject,
          topic,
          theory_done: false,
          rev_24h: false,
          rev_7d: false,
          rev_30d: false,
          questions_done: 0,
          questions_correct: 0,
          weight: clampWeight(weight ?? 1),
          // created_at escalonado preserva a ordem do edital
          created_at: new Date(base + i * 1000).toISOString(),
        });
        i += 1;
      }
    }
    let { error } = await supabase.from("syllabus_topics").insert(rows);
    if (error && isMissingWeightColumn(error)) {
      // Sem a coluna weight: semeia sem ela e guarda os pesos neste aparelho.
      for (const [subject, , weight] of SEED[profile]) {
        rememberLocalWeight(subjectId(profile, subject), clampWeight(weight ?? 1));
      }
      const withoutWeight = rows.map(({ weight: _weight, ...rest }) => rest);
      ({ error } = await supabase.from("syllabus_topics").insert(withoutWeight));
    }
    if (!error) lsWrite(flag, true);
  }

  const { data: settings } = await supabase.from("duo_settings").select("id").limit(1);
  if (!settings || settings.length === 0) {
    await supabase.from("duo_settings").insert({ weekly_goal_hours: 20 }).then(
      () => undefined,
      () => undefined,
    );
  }
}

// ---------------------------------------------------------------------------
// Plano DPDF da Nathaly (edital verticalizado + pesos + contagem regressiva)
// ---------------------------------------------------------------------------
// Garantido a cada login dela (real ou local), de forma idempotente: as
// matérias genéricas que correspondem a disciplinas da DPDF são renomeadas
// no lugar (tópicos, marcações e questões preservados), as disciplinas/
// tópicos que faltam são adicionados, os Pesos 1/2/3 são definidos pela
// quantidade de questões na primeira aplicação e a contagem regressiva
// passa a ser a prova de 21/02/2027. Nada é apagado, ajustes dela (pesos,
// contagem com data) não são desfeitos e o perfil da Camille não é tocado.
// A matéria Fiscalização de Contratos de TI sinaliza a primeira aplicação;
// nas seguintes, só se completa o que estiver faltando.

/** Comparação sem acento/caixa para não duplicar matéria/tópico. */
function normalizeKeyText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const DPDF_SUBJECT_ORDER = new Map(DPDF_SUBJECTS.map((s, i) => [s.name, i]));

/** No edital da Nathaly, disciplinas da DPDF primeiro, na ordem do plano. */
function sortSubjectsForDisplay(subjects: Subject[]): Subject[] {
  return [...subjects].sort((a, b) => {
    if (a.profile !== "nathaly" || b.profile !== "nathaly") return 0;
    const ai = DPDF_SUBJECT_ORDER.get(a.name);
    const bi = DPDF_SUBJECT_ORDER.get(b.name);
    if (ai !== undefined && bi !== undefined) return ai - bi;
    if (ai !== undefined) return -1;
    if (bi !== undefined) return 1;
    return 0;
  });
}

async function applyDpdfWeightsRemote(userId: string): Promise<void> {
  const weighted: Array<[string, SubjectWeight]> = [
    ...DPDF_SUBJECTS.map((s) => [s.name, s.weight] as [string, SubjectWeight]),
    ...DPDF_OFF_SYLLABUS_SUBJECTS.map(
      (name) => [`${name}${DPDF_OFF_SYLLABUS_SUFFIX}`, 1] as [string, SubjectWeight],
    ),
  ];
  for (const [name, weight] of weighted) {
    rememberLocalWeight(subjectId("nathaly", name), weight);
  }
  for (const [name, weight] of weighted) {
    const { error } = await supabase
      .from("syllabus_topics")
      .update({ weight })
      .eq("user_id", userId)
      .eq("subject", name);
    // Sem a coluna weight, os pesos já ficaram neste aparelho.
    if (error && isMissingWeightColumn(error)) return;
  }
}

/**
 * A contagem da DPDF deve ser preenchida quando ainda não há DATA da prova
 * e o concurso alvo está vazio, já é a DPDF ou é um foco antigo automático
 * (ex.: "Analista de TI · TRT…", gravado na criação da conta). Um alvo que
 * ela mesma escolheu, sem data, é respeitado. Antes, bastava existir um
 * target_exam qualquer — mesmo sem exam_date — para a contagem nunca ser
 * gravada e o painel ficar em "Definir data da prova".
 */
function shouldFillDpdfCountdown(targetExam: string, examDate: string | null): boolean {
  if (examDate) return false;
  const target = normalizeKeyText(targetExam);
  return (
    !target ||
    target.includes("dpdf") ||
    target.includes("defensoria") ||
    target.includes("desenvolvimento de sistemas") ||
    target.includes("trt")
  );
}

async function ensureDpdfCountdownRemote(userId: string, force: boolean): Promise<void> {
  if (!force) {
    const local = readLocalCountdowns().nathaly;
    const { data } = await supabase.from("profiles").select("*").eq("id", userId).limit(1);
    const row = (data?.[0] ?? null) as Record<string, unknown> | null;
    const remoteTarget = row ? str(row.target_exam).trim() : "";
    const remoteDate = row ? normalizeExamDate(row.exam_date) : null;
    if (remoteDate) return;
    const effectiveTarget = remoteTarget || local.targetExam;
    if (local.examDate) {
      // A data já aparece pelo espelho local; persiste no banco se o alvo é
      // a DPDF (ou está vazio), sem trocar a data que ela já vê.
      if (!shouldFillDpdfCountdown(effectiveTarget, null)) return;
      await api
        .setExamCountdown({
          profile: "nathaly",
          targetExam: effectiveTarget || DPDF_EXAM.targetExam,
          examDate: local.examDate,
        })
        .catch(() => undefined);
      return;
    }
    if (!shouldFillDpdfCountdown(effectiveTarget, null)) return;
  }
  await api
    .setExamCountdown({
      profile: "nathaly",
      targetExam: DPDF_EXAM.targetExam,
      examDate: DPDF_EXAM.examDate,
    })
    .catch(() => undefined);
}

function applyDpdfPlanLocal(): void {
  const state = readLocalState();
  const mine = () => state.subjects.filter((s) => s.profile === "nathaly");
  const renameSubject = (from: string, to: string) => {
    const subject = mine().find((s) => s.name === from);
    if (!subject || mine().some((s) => s.name === to)) return;
    const oldId = subject.id;
    subject.name = to;
    subject.id = subjectId("nathaly", to);
    for (const topic of state.topics) {
      if (topic.subjectId === oldId) topic.subjectId = subject.id;
    }
  };
  const ensureSubjectTopics = (
    name: string,
    weight: SubjectWeight,
    topicNames: string[],
    setWeight = true,
  ) => {
    let subject = mine().find((s) => normalizeKeyText(s.name) === normalizeKeyText(name));
    if (!subject) {
      subject = {
        id: subjectId("nathaly", name),
        profile: "nathaly",
        name,
        sort: state.subjects.length,
        weight,
      };
      state.subjects.push(subject);
    } else if (setWeight) {
      // Só na primeira aplicação: depois, o peso que ela ajustou fica.
      subject.weight = weight;
    }
    const existingTopics = new Set(
      state.topics.filter((t) => t.subjectId === subject.id).map((t) => normalizeKeyText(t.name)),
    );
    for (const topicName of topicNames) {
      if (existingTopics.has(normalizeKeyText(topicName))) continue;
      existingTopics.add(normalizeKeyText(topicName));
      state.topics.push({
        id: `local-topic-plano-${state.topics.length + 1}`,
        subjectId: subject.id,
        profile: "nathaly",
        name: topicName,
        theory: false,
        rev24: false,
        rev7: false,
        rev30: false,
        theoryAt: null,
        questionsDone: 0,
        questionsCorrect: 0,
        sort: state.topics.length,
      });
    }
    return subject;
  };

  // Idempotente a cada login dela: completa o que faltar (matéria/tópico do
  // plano) sem apagar progresso nem desfazer pesos/contagem que ela ajustou.
  // Se uma aplicação anterior parou no meio, a próxima termina o serviço.
  const firstApplication = !mine().some((s) => s.name === DPDF_APPLIED_MARKER);
  for (const [from, to] of DPDF_SUBJECT_RENAMES) renameSubject(from, to);
  if (firstApplication) {
    for (const name of DPDF_OFF_SYLLABUS_SUBJECTS) {
      renameSubject(name, `${name}${DPDF_OFF_SYLLABUS_SUFFIX}`);
    }
  }
  for (const dpdfSubject of DPDF_SUBJECTS) {
    ensureSubjectTopics(dpdfSubject.name, dpdfSubject.weight, dpdfSubject.topics, firstApplication);
  }
  if (firstApplication) {
    for (const subject of mine()) {
      if (subject.name.endsWith(DPDF_OFF_SYLLABUS_SUFFIX)) subject.weight = 1;
    }
  } else {
    const dpdfPresent = mine().filter((s) => DPDF_SUBJECT_ORDER.has(s.name));
    if (dpdfPresent.length > 0 && dpdfPresent.every((s) => s.weight === 1)) {
      for (const subject of dpdfPresent) {
        subject.weight = DPDF_SUBJECTS[DPDF_SUBJECT_ORDER.get(subject.name) ?? 0]?.weight ?? 1;
      }
    }
  }
  const countdown = state.examCountdowns?.nathaly;
  if (firstApplication || shouldFillDpdfCountdown(countdown?.targetExam ?? "", countdown?.examDate ?? null)) {
    state.examCountdowns = {
      ...state.examCountdowns,
      nathaly: { targetExam: DPDF_EXAM.targetExam, examDate: DPDF_EXAM.examDate },
    };
    rememberLocalCountdown("nathaly", state.examCountdowns.nathaly);
  }
  // Trilha dupla: base comum do CONFEF/TJDFT. Redes e Direito Administrativo
  // voltam ao nome normal (são base comum, não matéria fora do plano) e
  // ganham os tópicos que faltam, a cada login, sem duplicar.
  const firstBaseCommon = !mine().some((s) => s.name === BASE_COMMON_MARKER);
  for (const name of DPDF_OFF_SYLLABUS_SUBJECTS) {
    renameSubject(`${name}${DPDF_OFF_SYLLABUS_SUFFIX}`, name);
  }
  for (const baseSubject of BASE_COMMON_SUBJECTS) {
    ensureSubjectTopics(baseSubject.name, baseSubject.weight, baseSubject.topics, firstBaseCommon);
  }
  for (const [name, extraTopics] of Object.entries(BASE_COMMON_EXTRA_TOPICS)) {
    const subject = mine().find((s) => s.name === name);
    if (subject) ensureSubjectTopics(name, subject.weight, extraTopics, false);
  }
  state.subjects = sortSubjectsForDisplay(state.subjects);
  writeLocalState(state);
}

/**
 * Aplica/garante o plano da Nathaly nos dados dela, de forma idempotente a
 * cada login: renomeia equivalentes no lugar, insere só as matérias/tópicos
 * que faltam e completa pesos/contagem que ainda não foram definidos — sem
 * apagar progresso, sem desfazer ajustes dela e sem tocar na Camille.
 * Retorna false quando o Supabase não respondeu/recusou, para quem chamou
 * poder tentar de novo (antes a falha era silenciosa e o plano simplesmente
 * não aparecia).
 */
export async function applyDpdfPlan(profile: Profile): Promise<boolean> {
  if (profile !== "nathaly") return true;
  if (localMode) {
    applyDpdfPlanLocal();
    return true;
  }
  if (!currentUser || selfProfile !== "nathaly") return false;
  const userId = currentUser.id;

  const { data, error } = await supabase
    .from("syllabus_topics")
    .select("*")
    .eq("user_id", userId);
  if (error || !data) return false;
  const rows = data as Array<Record<string, unknown>>;
  const subjectNames = new Set(rows.map((r) => str(r.subject)));
  const firstApplication = !subjectNames.has(DPDF_APPLIED_MARKER);

  // Renomeia as matérias equivalentes sempre no lugar: as linhas (e o
  // progresso nelas) são as mesmas. O sufixo "(fora do edital DPDF)" só
  // entra na primeira aplicação — depois a base comum já devolveu o nome.
  const renames: Array<[string, string]> = [
    ...DPDF_SUBJECT_RENAMES,
    ...(firstApplication
      ? DPDF_OFF_SYLLABUS_SUBJECTS.map(
          (name) => [name, `${name}${DPDF_OFF_SYLLABUS_SUFFIX}`] as [string, string],
        )
      : []),
  ];
  for (const [from, to] of renames) {
    if (!subjectNames.has(from) || subjectNames.has(to)) continue;
    const { error: renameError } = await supabase
      .from("syllabus_topics")
      .update({ subject: to })
      .eq("user_id", userId)
      .eq("subject", from);
    if (renameError) return false;
    subjectNames.delete(from);
    subjectNames.add(to);
    for (const row of rows) {
      if (str(row.subject) === from) row.subject = to;
    }
  }

  // Adiciona as disciplinas/tópicos do plano que ainda não existem — também
  // quando o marcador já existe, para completar uma aplicação parcial.
  const existingTopicKeys = new Set(
    rows
      .filter((r) => str(r.topic))
      .map((r) => `${normalizeKeyText(str(r.subject))}::${normalizeKeyText(str(r.topic))}`),
  );
  const newRows: Array<Record<string, unknown>> = [];
  const base = Date.now();
  for (const dpdfSubject of DPDF_SUBJECTS) {
    for (const topic of dpdfSubject.topics) {
      const key = `${normalizeKeyText(dpdfSubject.name)}::${normalizeKeyText(topic)}`;
      if (existingTopicKeys.has(key)) continue;
      existingTopicKeys.add(key);
      newRows.push({
        user_id: userId,
        subject: dpdfSubject.name,
        topic,
        theory_done: false,
        rev_24h: false,
        rev_7d: false,
        rev_30d: false,
        questions_done: 0,
        questions_correct: 0,
        weight: dpdfSubject.weight,
        created_at: new Date(base + newRows.length * 1000).toISOString(),
      });
    }
  }
  for (let start = 0; start < newRows.length; start += 200) {
    const chunk = newRows.slice(start, start + 200);
    let { error: insertError } = await supabase.from("syllabus_topics").insert(chunk);
    if (insertError && isMissingWeightColumn(insertError)) {
      const withoutWeight = chunk.map(({ weight: _weight, ...rest }) => rest);
      ({ error: insertError } = await supabase.from("syllabus_topics").insert(withoutWeight));
    }
    if (insertError) return false;
  }

  if (firstApplication) {
    await applyDpdfWeightsRemote(userId);
  } else {
    // Conta já semeada com o edital do plano, mas pesos nunca definidos:
    // define uma vez; pesos que ela ajustou não são sobrescritos.
    const localWeights = readLocalWeights();
    const dpdfRows = rows.filter((r) => DPDF_SUBJECT_ORDER.has(str(r.subject)));
    const weightsUnset =
      dpdfRows.length > 0 &&
      dpdfRows.every((r) => r.weight == null || clampWeight(r.weight) === 1) &&
      !DPDF_SUBJECTS.some(
        (s) => s.weight > 1 && (localWeights[subjectId("nathaly", s.name)] ?? 1) > 1,
      );
    if (weightsUnset) await applyDpdfWeightsRemote(userId);
  }
  await ensureDpdfCountdownRemote(userId, firstApplication);
  return applyBaseCommonRemote(userId);
}

/**
 * Trilha dupla no Supabase: garante a base comum do CONFEF/TJDFT a cada
 * login dela (só insere o que falta). Redes e Direito Administrativo voltam
 * ao nome normal e ganham os tópicos que faltam; Peso 1 até a prova da DPDF
 * é definido só na primeira aplicação da base comum.
 */
async function applyBaseCommonRemote(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("syllabus_topics")
    .select("*")
    .eq("user_id", userId);
  if (error || !data) return false;
  const rows = data as Array<Record<string, unknown>>;
  const subjectNames = new Set(rows.map((r) => str(r.subject)));
  const firstBaseCommon = !subjectNames.has(BASE_COMMON_MARKER);

  for (const name of DPDF_OFF_SYLLABUS_SUBJECTS) {
    const suffixed = `${name}${DPDF_OFF_SYLLABUS_SUFFIX}`;
    if (!subjectNames.has(suffixed) || subjectNames.has(name)) continue;
    const { error: renameError } = await supabase
      .from("syllabus_topics")
      .update({ subject: name })
      .eq("user_id", userId)
      .eq("subject", suffixed);
    if (renameError) return false;
    subjectNames.delete(suffixed);
    subjectNames.add(name);
    for (const row of rows) {
      if (str(row.subject) === suffixed) row.subject = name;
    }
  }

  const existingTopicKeys = new Set(
    rows
      .filter((r) => str(r.topic))
      .map((r) => `${normalizeKeyText(str(r.subject))}::${normalizeKeyText(str(r.topic))}`),
  );
  const wanted: Array<{ name: string; weight: SubjectWeight; topics: string[] }> = [
    ...BASE_COMMON_SUBJECTS.map((s) => ({ name: s.name, weight: s.weight, topics: s.topics })),
    // Tópicos extras só nas matérias que ela já tem (não recria excluída).
    ...Object.entries(BASE_COMMON_EXTRA_TOPICS)
      .filter(([name]) => subjectNames.has(name))
      .map(([name, topics]) => ({ name, weight: 1 as SubjectWeight, topics })),
  ];
  const newRows: Array<Record<string, unknown>> = [];
  const base = Date.now();
  for (const subject of wanted) {
    if (firstBaseCommon) rememberLocalWeight(subjectId("nathaly", subject.name), subject.weight);
    for (const topic of subject.topics) {
      const key = `${normalizeKeyText(subject.name)}::${normalizeKeyText(topic)}`;
      if (existingTopicKeys.has(key)) continue;
      existingTopicKeys.add(key);
      newRows.push({
        user_id: userId,
        subject: subject.name,
        topic,
        theory_done: false,
        rev_24h: false,
        rev_7d: false,
        rev_30d: false,
        questions_done: 0,
        questions_correct: 0,
        weight: subject.weight,
        created_at: new Date(base + newRows.length * 1000).toISOString(),
      });
    }
  }
  for (let start = 0; start < newRows.length; start += 200) {
    const chunk = newRows.slice(start, start + 200);
    let { error: insertError } = await supabase.from("syllabus_topics").insert(chunk);
    if (insertError && isMissingWeightColumn(insertError)) {
      const withoutWeight = chunk.map(({ weight: _weight, ...rest }) => rest);
      ({ error: insertError } = await supabase.from("syllabus_topics").insert(withoutWeight));
    }
    if (insertError) return false;
  }
  if (firstBaseCommon) {
    // Peso 1 nas matérias da base comum que já existiam (Redes/Direito Adm).
    for (const name of DPDF_OFF_SYLLABUS_SUBJECTS) {
      if (!subjectNames.has(name)) continue;
      rememberLocalWeight(subjectId("nathaly", name), 1);
      const { error: weightError } = await supabase
        .from("syllabus_topics")
        .update({ weight: 1 })
        .eq("user_id", userId)
        .eq("subject", name);
      if (weightError && isMissingWeightColumn(weightError)) break;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Simulados & Discursiva (tabela mock_exams + fallback localStorage)
// ---------------------------------------------------------------------------
// A tabela mock_exams pode ainda não existir no projeto ou o preview pode
// bloquear a rede: nesses casos o simulado é gravado em localStorage
// (duo-mock-exams-local-v1) e mesclado na leitura, então nada se perde.
// Quando a tabela responde, os registros remotos mandam e os locais (ids
// "local-mock-…") continuam visíveis até serem excluídos.
const LOCAL_MOCK_EXAMS_KEY = "duo-mock-exams-local-v1";

function readLocalMockExams(): MockExam[] {
  const stored = lsRead<MockExam[]>(LOCAL_MOCK_EXAMS_KEY, []);
  return Array.isArray(stored) ? stored.filter((m) => m && typeof m.id === "string") : [];
}
function writeLocalMockExams(exams: MockExam[]) {
  lsWrite(LOCAL_MOCK_EXAMS_KEY, exams);
}

/** Aceita os nomes de coluna mais prováveis da mock_exams, sem quebrar se variar. */
function mockExamFromRow(row: Record<string, unknown>): MockExam | null {
  const profile = profileByUserId.get(str(row.user_id));
  if (!profile) return null;
  const pick = (...keys: string[]) => {
    for (const key of keys) if (row[key] !== undefined && row[key] !== null) return row[key];
    return null;
  };
  const essayScore = pick("essay_score", "discursive_score", "redacao_score", "writing_score");
  const essayMax = pick("essay_max", "discursive_max", "redacao_max", "writing_max");
  const rawDate = str(pick("exam_date", "date", "taken_at", "realized_at") ?? "");
  const createdAt = str(row.created_at) || new Date().toISOString();
  return {
    id: str(row.id),
    profile,
    name: str(pick("name", "title", "exam_name")) || "Simulado",
    bank: str(pick("bank", "board", "exam_board", "banca")) || "Outra",
    date: /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : createdAt.slice(0, 10),
    objectiveScore: num(pick("objective_score", "score", "objective_points")),
    objectiveMax: num(pick("objective_max", "max_score", "objective_total")) || 100,
    essayScore: essayScore === null ? null : num(essayScore),
    essayMax: essayMax === null ? null : num(essayMax),
    durationMinutes: num(pick("duration_minutes", "time_minutes", "total_minutes")),
    notes: str(pick("notes", "observations", "observacoes")),
    createdAt,
  };
}

function mockExamToRow(exam: Omit<MockExam, "id" | "createdAt">, userId: string) {
  return {
    user_id: userId,
    name: exam.name,
    bank: exam.bank,
    exam_date: exam.date,
    objective_score: exam.objectiveScore,
    objective_max: exam.objectiveMax,
    essay_score: exam.essayScore,
    essay_max: exam.essayMax,
    duration_minutes: exam.durationMinutes,
    notes: exam.notes,
  };
}

function sortMockExams(exams: MockExam[]): MockExam[] {
  return [...exams].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
}

// ---------------------------------------------------------------------------
// Leitura do estado completo
// ---------------------------------------------------------------------------
const EMPTY_STATE: State = {
  subjects: [],
  topics: [],
  sessions: [],
  errors: [],
  mockExams: [],
  weeklyGoalHours: 20,
  examCountdowns: EMPTY_COUNTDOWNS,
};

function subjectId(profile: Profile, name: string): string {
  return `${profile}::${name}`;
}
function parseSubjectId(id: string): { profile: Profile; name: string } {
  const idx = id.indexOf("::");
  const profile = (idx > 0 ? id.slice(0, idx) : "nathaly") as Profile;
  return { profile, name: idx > 0 ? id.slice(idx + 2) : id };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

async function getState(): Promise<State> {
  if (localMode) return readLocalState();
  const [profilesRes, topicsRes, sessionsRes, errorsRes, settingsRes, mockExamsRes] = await Promise.all([
    supabase.from("profiles").select("*"),
    supabase.from("syllabus_topics").select("*").order("created_at", { ascending: true }),
    supabase.from("study_sessions").select("*").order("created_at", { ascending: false }).limit(1000),
    supabase.from("error_notebook").select("*").order("created_at", { ascending: false }).limit(1000),
    supabase.from("duo_settings").select("*").order("id", { ascending: true }).limit(1),
    // mock_exams pode ainda não existir: erro aqui NÃO derruba o estado,
    // só ativa a leitura dos simulados guardados em localStorage.
    supabase.from("mock_exams").select("*").order("created_at", { ascending: false }).limit(1000),
  ]);

  const profileRows = (profilesRes.data ?? []) as Array<Record<string, unknown>>;
  if (profilesRes.data) applyProfileRows(profileRows);
  const remoteCountdowns: Partial<Record<Profile, ExamCountdown>> = {};
  for (const row of profileRows) {
    // A própria linha vale pelo perfil já resolvido no login, mesmo se o
    // nome/cor gravados nela estiverem irreconhecíveis.
    const key =
      currentUser && row.id === currentUser.id && selfProfile
        ? selfProfile
        : profileKeyFromRow(row);
    if (!key) continue;
    remoteCountdowns[key] = {
      targetExam: str(row.target_exam).trim(),
      examDate: normalizeExamDate(row.exam_date),
    };
  }
  const examCountdowns = mergeCountdowns(remoteCountdowns, readLocalCountdowns());

  const firstError = topicsRes.error ?? sessionsRes.error ?? errorsRes.error;
  if (firstError) {
    // Antes do login, a Home só mostra os indicadores se a leitura pública
    // for permitida; logada, um erro de leitura precisa aparecer.
    if (!currentUser) return EMPTY_STATE;
    throw friendlyError(firstError, "Não consegui carregar os dados do Supabase.");
  }

  const topicRows = (topicsRes.data ?? []) as Array<Record<string, unknown>>;
  const sessionRows = (sessionsRes.data ?? []) as Array<Record<string, unknown>>;
  const errorRows = (errorsRes.data ?? []) as Array<Record<string, unknown>>;
  cheersColumnKnown = sessionRows.some((r) => "cheers" in r);

  const theoryAtMap = lsRead<Record<string, string>>("duo-theory-at", {});
  const cheersMap = lsRead<Record<string, number>>("duo-cheers", {});

  const localWeights = readLocalWeights();
  const subjects: Subject[] = [];
  const subjectById = new Map<string, Subject>();
  const topics: Topic[] = [];
  for (const row of topicRows) {
    const profile = profileByUserId.get(str(row.user_id));
    if (!profile) continue;
    const name = str(row.subject) || "Geral";
    const sid = subjectId(profile, name);
    // Peso da disciplina: a coluna `weight` do banco manda; sem ela (ou sem
    // valor), vale o peso guardado neste aparelho. Linhas antigas/importadas
    // sem peso não rebaixam a disciplina: fica o maior peso encontrado.
    const rowWeight = "weight" in row && row.weight != null ? clampWeight(row.weight) : null;
    const existingSubject = subjectById.get(sid);
    if (!existingSubject) {
      const subject: Subject = {
        id: sid,
        profile,
        name,
        sort: subjects.length,
        weight: rowWeight ?? localWeights[sid] ?? 1,
      };
      subjectById.set(sid, subject);
      subjects.push(subject);
    } else if (rowWeight !== null && rowWeight > existingSubject.weight) {
      existingSubject.weight = rowWeight;
    }
    const topicName = str(row.topic);
    if (!topicName) continue; // linha-placeholder de matéria sem tópicos
    topics.push({
      id: str(row.id),
      subjectId: sid,
      profile,
      name: topicName,
      theory: row.theory_done === true,
      rev24: row.rev_24h === true,
      rev7: row.rev_7d === true,
      rev30: row.rev_30d === true,
      theoryAt: typeof row.theory_at === "string" ? row.theory_at : (theoryAtMap[str(row.id)] ?? null),
      questionsDone: num(row.questions_done),
      questionsCorrect: num(row.questions_correct),
      sort: topics.length,
    });
  }

  const sessions: Session[] = [];
  for (const row of sessionRows) {
    const profile = profileByUserId.get(str(row.user_id));
    if (!profile) continue;
    const subjectName = str(row.subject) || "Estudo livre";
    const topicName = str(row.topic);
    const { clean: notes, cheers: markerCheers } = splitCheers(str(row.notes));
    const match = topicName
      ? topics.find((t) => t.profile === profile && t.name === topicName && t.subjectId === subjectId(profile, subjectName))
      : undefined;
    sessions.push({
      id: str(row.id),
      profile,
      subjectName,
      topicId: match?.id ?? null,
      topicName,
      category: str(row.category) || "Teoria/PDF",
      minutes: num(row.duration_minutes),
      questions: num(row.questions_done),
      correct: num(row.questions_correct),
      notes,
      source: notes.startsWith(GRAN_NOTE) ? "gran" : "manual",
      cheers: "cheers" in row ? num(row.cheers) : (markerCheers ?? cheersMap[str(row.id)] ?? 0),
      createdAt: str(row.created_at) || new Date().toISOString(),
    });
  }

  const errors: ErrorNote[] = [];
  for (const row of errorRows) {
    const profile = profileByUserId.get(str(row.user_id));
    if (!profile) continue;
    errors.push({
      id: str(row.id),
      profile,
      subjectName: str(row.subject) || "Geral",
      summary: str(row.statement),
      reason: str(row.error_reason) || "Lacuna teórica",
      answer: str(row.correct_answer),
      mastered: row.mastered === true,
      createdAt: str(row.created_at) || new Date().toISOString(),
    });
  }

  const remoteMockExams = mockExamsRes.error
    ? []
    : ((mockExamsRes.data ?? []) as Array<Record<string, unknown>>)
        .map(mockExamFromRow)
        .filter((m): m is MockExam => m !== null);
  const localMockExams = readLocalMockExams();
  const localIds = new Set(localMockExams.map((m) => m.id));
  const mockExams = sortMockExams([
    // A cópia local vence a remota de mesmo id (edição feita sem acesso à tabela).
    ...remoteMockExams.filter((m) => !localIds.has(m.id)),
    ...localMockExams,
  ]);

  const settingsRow = (settingsRes.data?.[0] ?? null) as Record<string, unknown> | null;
  const goal = settingsRow ? num(settingsRow.weekly_goal_hours) : 0;

  return {
    subjects: sortSubjectsForDisplay(subjects),
    topics,
    sessions,
    errors,
    mockExams,
    weeklyGoalHours: goal > 0 ? Math.round(goal) : 20,
    examCountdowns,
  };
}

// ---------------------------------------------------------------------------
// Realtime: qualquer mudança nas tabelas da dupla atualiza a tela na hora
// ---------------------------------------------------------------------------
export function subscribeRealtime(onChange: () => void): () => void {
  const channel = supabase.channel("duo-coop-realtime");
  for (const table of ["study_sessions", "syllabus_topics", "error_notebook", "duo_settings", "profiles", "mock_exams"]) {
    channel.on("postgres_changes", { event: "*", schema: "public", table }, () => onChange());
  }
  channel.subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

// ---------------------------------------------------------------------------
// Mutações (mesma interface que as telas já usavam)
// ---------------------------------------------------------------------------
const TOPIC_COLUMNS = {
  theory: "theory_done",
  rev24: "rev_24h",
  rev7: "rev_7d",
  rev30: "rev_30d",
} as const;

export const api = {
  getState: (_args: Record<string, never>) => getState(),

  async toggleTopic(args: { topicId: string; field: keyof typeof TOPIC_COLUMNS; value: boolean }) {
    if (localMode) {
      const state = readLocalState();
      const topic = state.topics.find((t) => t.id === args.topicId);
      if (topic) {
        topic[args.field] = args.value;
        if (args.field === "theory") topic.theoryAt = args.value ? new Date().toISOString() : null;
        writeLocalState(state);
      }
      return { ok: true as const };
    }
    const { error } = await supabase
      .from("syllabus_topics")
      .update({ [TOPIC_COLUMNS[args.field]]: args.value })
      .eq("id", args.topicId);
    if (error) throw friendlyError(error, "Não consegui salvar a marcação.");
    if (args.field === "theory") rememberTheoryAt(args.topicId, args.value);
    return { ok: true as const };
  },

  async addSubject(args: { profile: Profile; name: string; weight?: SubjectWeight }) {
    const name = args.name.trim();
    const weight = clampWeight(args.weight ?? 1);
    if (localMode) {
      const state = readLocalState();
      const id = subjectId(args.profile, name);
      const existing = state.subjects.find((s) => s.id === id);
      if (existing) existing.weight = weight;
      else state.subjects.push({ id, profile: args.profile, name, sort: state.subjects.length, weight });
      writeLocalState(state);
      return { id, savedLocally: false };
    }
    const row = { user_id: userIdFor(args.profile), subject: name, topic: "" };
    const { error } = await supabase.from("syllabus_topics").insert({ ...row, weight });
    if (error && isMissingWeightColumn(error)) {
      const { error: retryError } = await supabase.from("syllabus_topics").insert(row);
      if (retryError) throw friendlyError(retryError, "Não consegui adicionar a matéria.");
      rememberLocalWeight(subjectId(args.profile, name), weight);
      return { id: subjectId(args.profile, name), savedLocally: true };
    }
    if (error) throw friendlyError(error, "Não consegui adicionar a matéria.");
    rememberLocalWeight(subjectId(args.profile, name), weight);
    return { id: subjectId(args.profile, name), savedLocally: false };
  },

  /**
   * Define o Peso na Prova (1/2/3) de uma disciplina: atualiza a coluna
   * `weight` em todas as linhas dela em syllabus_topics. Sem a coluna no
   * banco, guarda neste aparelho (savedLocally) sem perder a escolha.
   */
  async setSubjectWeight(args: { subjectId: string; weight: SubjectWeight }) {
    const weight = clampWeight(args.weight);
    if (localMode) {
      const state = readLocalState();
      const subject = state.subjects.find((s) => s.id === args.subjectId);
      if (subject) {
        subject.weight = weight;
        writeLocalState(state);
      }
      return { ok: true as const, savedLocally: false };
    }
    const { profile, name } = parseSubjectId(args.subjectId);
    const { error } = await supabase
      .from("syllabus_topics")
      .update({ weight })
      .eq("user_id", userIdFor(profile))
      .eq("subject", name);
    if (error && isMissingWeightColumn(error)) {
      rememberLocalWeight(args.subjectId, weight);
      return { ok: true as const, savedLocally: true };
    }
    if (error) throw friendlyError(error, "Não consegui salvar o peso da disciplina.");
    rememberLocalWeight(args.subjectId, weight);
    return { ok: true as const, savedLocally: false };
  },

  async deleteSubject(args: { subjectId: string }) {
    if (localMode) {
      const state = readLocalState();
      state.subjects = state.subjects.filter((s) => s.id !== args.subjectId);
      state.topics = state.topics.filter((t) => t.subjectId !== args.subjectId);
      writeLocalState(state);
      return { ok: true as const };
    }
    const { profile, name } = parseSubjectId(args.subjectId);
    const weights = readLocalWeights();
    delete weights[args.subjectId];
    lsWrite(SUBJECT_WEIGHTS_KEY, weights);
    const { error } = await supabase
      .from("syllabus_topics")
      .delete()
      .eq("user_id", userIdFor(profile))
      .eq("subject", name);
    if (error) throw friendlyError(error, "Não consegui excluir a matéria.");
    return { ok: true as const };
  },

  async addTopic(args: { subjectId: string; name: string; weight?: SubjectWeight }) {
    const { profile, name: subject } = parseSubjectId(args.subjectId);
    if (localMode) {
      const state = readLocalState();
      const id = `local-topic-${Date.now()}`;
      state.topics.push({
        id,
        subjectId: args.subjectId,
        profile,
        name: args.name.trim(),
        theory: false,
        rev24: false,
        rev7: false,
        rev30: false,
        theoryAt: null,
        questionsDone: 0,
        questionsCorrect: 0,
        sort: state.topics.length,
      });
      writeLocalState(state);
      return { id };
    }
    const row = { user_id: userIdFor(profile), subject, topic: args.name.trim() };
    let { data, error } = await supabase
      .from("syllabus_topics")
      .insert({ ...row, weight: clampWeight(args.weight ?? 1) })
      .select("id")
      .single();
    if (error && isMissingWeightColumn(error)) {
      ({ data, error } = await supabase.from("syllabus_topics").insert(row).select("id").single());
    }
    if (error) throw friendlyError(error, "Não consegui adicionar o tópico.");
    return { id: str((data as Record<string, unknown>)?.id) };
  },

  /**
   * Importa matérias/tópicos detectados de um edital (PDF ou texto colado)
   * para o edital do perfil, ignorando o que já existe (comparação sem
   * acento/caixa). Matéria sem tópicos vira a linha-placeholder topic = "".
   */
  async importEdital(args: {
    profile: Profile;
    subjects: Array<{ name: string; topics: string[] }>;
  }): Promise<{ subjectsAdded: number; topicsAdded: number; skipped: number }> {
    const keyOf = (subject: string, topic: string) =>
      `${subject}::${topic}`
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
    const wanted = args.subjects
      .map((s) => ({
        name: s.name.trim(),
        topics: [...new Set(s.topics.map((t) => t.trim()).filter(Boolean))],
      }))
      .filter((s) => s.name.length > 0);
    let subjectsAdded = 0;
    let topicsAdded = 0;
    let skipped = 0;

    if (localMode) {
      const state = readLocalState();
      const existingSubjects = new Set(
        state.subjects.filter((s) => s.profile === args.profile).map((s) => keyOf(s.name, "")),
      );
      const existingTopics = new Set(
        state.topics
          .filter((t) => t.profile === args.profile)
          .map((t) => keyOf(state.subjects.find((s) => s.id === t.subjectId)?.name ?? "", t.name)),
      );
      for (const subject of wanted) {
        const existing = state.subjects.find(
          (s) => s.profile === args.profile && keyOf(s.name, "") === keyOf(subject.name, ""),
        );
        const sid = existing?.id ?? subjectId(args.profile, subject.name);
        if (!existing) {
          state.subjects.push({ id: sid, profile: args.profile, name: subject.name, sort: state.subjects.length, weight: 1 });
          existingSubjects.add(keyOf(subject.name, ""));
          subjectsAdded += 1;
        }
        for (const topic of subject.topics) {
          if (existingTopics.has(keyOf(subject.name, topic))) {
            skipped += 1;
            continue;
          }
          existingTopics.add(keyOf(subject.name, topic));
          state.topics.push({
            id: `local-topic-${Date.now()}-${topicsAdded}`,
            subjectId: sid,
            profile: args.profile,
            name: topic,
            theory: false,
            rev24: false,
            rev7: false,
            rev30: false,
            theoryAt: null,
            questionsDone: 0,
            questionsCorrect: 0,
            sort: state.topics.length,
          });
          topicsAdded += 1;
        }
      }
      writeLocalState(state);
      return { subjectsAdded, topicsAdded, skipped };
    }

    const userId = userIdFor(args.profile);
    const { data: existingRows, error: readError } = await supabase
      .from("syllabus_topics")
      .select("subject, topic")
      .eq("user_id", userId);
    if (readError) throw friendlyError(readError, "Não consegui ler seu edital atual para importar.");
    const existingSubjects = new Map<string, string>();
    const existingTopics = new Set<string>();
    for (const row of (existingRows ?? []) as Array<Record<string, unknown>>) {
      if (!existingSubjects.has(keyOf(str(row.subject), ""))) {
        existingSubjects.set(keyOf(str(row.subject), ""), str(row.subject));
      }
      if (str(row.topic)) existingTopics.add(keyOf(str(row.subject), str(row.topic)));
    }

    const rows: Array<Record<string, unknown>> = [];
    const base = Date.now();
    let i = 0;
    for (const wantedSubject of wanted) {
      // Reaproveita o nome já cadastrado ("Língua Portuguesa" x "LINGUA
      // PORTUGUESA") para não duplicar o card da matéria.
      const subject = {
        name: existingSubjects.get(keyOf(wantedSubject.name, "")) ?? wantedSubject.name,
        topics: wantedSubject.topics,
      };
      const isNewSubject = !existingSubjects.has(keyOf(subject.name, ""));
      if (isNewSubject) {
        existingSubjects.set(keyOf(subject.name, ""), subject.name);
        subjectsAdded += 1;
      }
      const newTopics = subject.topics.filter((topic) => {
        if (existingTopics.has(keyOf(subject.name, topic))) {
          skipped += 1;
          return false;
        }
        existingTopics.add(keyOf(subject.name, topic));
        return true;
      });
      if (newTopics.length === 0) {
        if (isNewSubject) {
          rows.push({
            user_id: userId,
            subject: subject.name,
            topic: "",
            created_at: new Date(base + i * 1000).toISOString(),
          });
          i += 1;
        }
        continue;
      }
      for (const topic of newTopics) {
        rows.push({
          user_id: userId,
          subject: subject.name,
          topic,
          theory_done: false,
          rev_24h: false,
          rev_7d: false,
          rev_30d: false,
          questions_done: 0,
          questions_correct: 0,
          // created_at escalonado preserva a ordem do edital importado
          created_at: new Date(base + i * 1000).toISOString(),
        });
        i += 1;
        topicsAdded += 1;
      }
    }

    for (let start = 0; start < rows.length; start += 200) {
      const { error } = await supabase.from("syllabus_topics").insert(rows.slice(start, start + 200));
      if (error) throw friendlyError(error, "Não consegui importar o edital.");
    }
    return { subjectsAdded, topicsAdded, skipped };
  },

  async deleteTopic(args: { topicId: string }) {
    if (localMode) {
      const state = readLocalState();
      state.topics = state.topics.filter((t) => t.id !== args.topicId);
      writeLocalState(state);
      return { ok: true as const };
    }
    const { error } = await supabase.from("syllabus_topics").delete().eq("id", args.topicId);
    if (error) throw friendlyError(error, "Não consegui excluir o tópico.");
    return { ok: true as const };
  },

  async saveSession(args: {
    profile: Profile;
    subjectName: string;
    topicId: string | null;
    topicName: string;
    category: string;
    minutes: number;
    questions: number;
    correct: number;
    notes: string;
    source: string;
    markTheory?: boolean;
  }) {
    const correct = Math.min(args.correct, args.questions);
    if (localMode) {
      const state = readLocalState();
      const id = `local-session-${Date.now()}`;
      state.sessions.unshift({
        id,
        profile: args.profile,
        subjectName: args.subjectName,
        topicId: args.topicId,
        topicName: args.topicName,
        category: args.category,
        minutes: args.minutes,
        questions: args.questions,
        correct,
        notes: splitCheers(args.notes).clean,
        source: args.source,
        cheers: 0,
        createdAt: new Date().toISOString(),
      });
      if (args.topicId) {
        const topic = state.topics.find((t) => t.id === args.topicId);
        if (topic) {
          topic.questionsDone += args.questions;
          topic.questionsCorrect += correct;
          const shouldMarkTheory = args.markTheory ?? args.category !== "Questões";
          if (!topic.theory && shouldMarkTheory) {
            topic.theory = true;
            topic.theoryAt = new Date().toISOString();
          }
        }
      }
      writeLocalState(state);
      return { id };
    }
    const { data, error } = await supabase
      .from("study_sessions")
      .insert({
        user_id: userIdFor(args.profile),
        subject: args.subjectName,
        topic: args.topicName,
        category: args.category,
        duration_minutes: args.minutes,
        questions_done: args.questions,
        questions_correct: correct,
        notes: splitCheers(args.notes).clean,
      })
      .select("id")
      .single();
    if (error) throw friendlyError(error, "Não consegui salvar a sessão.");

    if (args.topicId) {
      const { data: topicRow } = await supabase
        .from("syllabus_topics")
        .select("theory_done, questions_done, questions_correct")
        .eq("id", args.topicId)
        .single();
      if (topicRow) {
        const row = topicRow as Record<string, unknown>;
        const patch: Record<string, unknown> = {
          questions_done: num(row.questions_done) + args.questions,
          questions_correct: num(row.questions_correct) + correct,
        };
        const shouldMarkTheory = args.markTheory ?? args.category !== "Questões";
        if (row.theory_done !== true && shouldMarkTheory) {
          patch.theory_done = true;
          rememberTheoryAt(args.topicId, true);
        }
        await supabase.from("syllabus_topics").update(patch).eq("id", args.topicId);
      }
    }
    return { id: str((data as Record<string, unknown>)?.id) };
  },

  async deleteSession(args: { sessionId: string }) {
    if (localMode) {
      const state = readLocalState();
      state.sessions = state.sessions.filter((s) => s.id !== args.sessionId);
      writeLocalState(state);
      return { ok: true as const };
    }
    const { error } = await supabase.from("study_sessions").delete().eq("id", args.sessionId);
    if (error) throw friendlyError(error, "Não consegui excluir o registro.");
    return { ok: true as const };
  },

  async cheerSession(args: { sessionId: string }) {
    if (localMode) {
      const state = readLocalState();
      const session = state.sessions.find((s) => s.id === args.sessionId);
      if (!session) throw new Error("Registro não encontrado.");
      session.cheers += 1;
      writeLocalState(state);
      return { cheers: session.cheers };
    }
    if (cheersColumnKnown) {
      const { data, error } = await supabase
        .from("study_sessions")
        .select("cheers")
        .eq("id", args.sessionId)
        .single();
      if (error) throw friendlyError(error, "Não consegui registrar o incentivo.");
      const cheers = num((data as Record<string, unknown>)?.cheers) + 1;
      const { error: updateError } = await supabase
        .from("study_sessions")
        .update({ cheers })
        .eq("id", args.sessionId);
      if (updateError) throw friendlyError(updateError, "Não consegui registrar o incentivo.");
      return { cheers };
    }
    const { data, error } = await supabase
      .from("study_sessions")
      .select("notes")
      .eq("id", args.sessionId)
      .single();
    if (error) throw friendlyError(error, "Não consegui registrar o incentivo.");
    const notes = str((data as Record<string, unknown>)?.notes);
    const cheers = (splitCheers(notes).cheers ?? 0) + 1;
    const { error: updateError } = await supabase
      .from("study_sessions")
      .update({ notes: withCheers(notes, cheers) })
      .eq("id", args.sessionId);
    if (updateError) throw friendlyError(updateError, "Não consegui registrar o incentivo.");
    const map = lsRead<Record<string, number>>("duo-cheers", {});
    map[args.sessionId] = cheers;
    lsWrite("duo-cheers", map);
    return { cheers };
  },

  async importGran(args: {
    profile: Profile;
    rows: Array<{ subject: string; questions: number; correct: number }>;
  }) {
    if (localMode) {
      const state = readLocalState();
      const valid = args.rows.filter((r) => r.questions > 0);
      valid.forEach((r, i) => {
        state.sessions.unshift({
          id: `local-session-${Date.now()}-${i}`,
          profile: args.profile,
          subjectName: r.subject,
          topicId: null,
          topicName: "",
          category: "Questões",
          minutes: 0,
          questions: r.questions,
          correct: Math.min(r.correct, r.questions),
          notes: GRAN_NOTE,
          source: "gran",
          cheers: 0,
          createdAt: new Date().toISOString(),
        });
      });
      writeLocalState(state);
      return { imported: valid.length };
    }
    const rows = args.rows
      .filter((r) => r.questions > 0)
      .map((r) => ({
        user_id: userIdFor(args.profile),
        subject: r.subject,
        topic: "",
        category: "Questões",
        duration_minutes: 0,
        questions_done: r.questions,
        questions_correct: Math.min(r.correct, r.questions),
        notes: GRAN_NOTE,
      }));
    if (rows.length === 0) return { imported: 0 };
    const { error } = await supabase.from("study_sessions").insert(rows);
    if (error) throw friendlyError(error, "Não consegui importar do Gran Cursos.");
    return { imported: rows.length };
  },

  async addError(args: {
    profile: Profile;
    subjectName: string;
    summary: string;
    reason: string;
    answer: string;
  }) {
    if (localMode) {
      const state = readLocalState();
      const id = `local-error-${Date.now()}`;
      state.errors.unshift({
        id,
        profile: args.profile,
        subjectName: args.subjectName,
        summary: args.summary,
        reason: args.reason,
        answer: args.answer,
        mastered: false,
        createdAt: new Date().toISOString(),
      });
      writeLocalState(state);
      return { id };
    }
    const { data, error } = await supabase
      .from("error_notebook")
      .insert({
        user_id: userIdFor(args.profile),
        subject: args.subjectName,
        statement: args.summary,
        error_reason: args.reason,
        correct_answer: args.answer,
        mastered: false,
      })
      .select("id")
      .single();
    if (error) throw friendlyError(error, "Não consegui salvar o erro.");
    return { id: str((data as Record<string, unknown>)?.id) };
  },

  async toggleErrorMastered(args: { errorId: string; mastered: boolean }) {
    if (localMode) {
      const state = readLocalState();
      const note = state.errors.find((e) => e.id === args.errorId);
      if (note) {
        note.mastered = args.mastered;
        writeLocalState(state);
      }
      return { ok: true as const };
    }
    const { error } = await supabase
      .from("error_notebook")
      .update({ mastered: args.mastered })
      .eq("id", args.errorId);
    if (error) throw friendlyError(error, "Não consegui atualizar o erro.");
    return { ok: true as const };
  },

  async deleteError(args: { errorId: string }) {
    if (localMode) {
      const state = readLocalState();
      state.errors = state.errors.filter((e) => e.id !== args.errorId);
      writeLocalState(state);
      return { ok: true as const };
    }
    const { error } = await supabase.from("error_notebook").delete().eq("id", args.errorId);
    if (error) throw friendlyError(error, "Não consegui excluir o erro.");
    return { ok: true as const };
  },

  async setWeeklyGoal(args: { hours: number }) {
    if (localMode) {
      const state = readLocalState();
      state.weeklyGoalHours = args.hours;
      writeLocalState(state);
      return { ok: true as const };
    }
    const { data: existing } = await supabase
      .from("duo_settings")
      .select("id")
      .order("id", { ascending: true })
      .limit(1);
    const row = existing?.[0] as Record<string, unknown> | undefined;
    const { error } = row
      ? await supabase.from("duo_settings").update({ weekly_goal_hours: args.hours }).eq("id", row.id)
      : await supabase.from("duo_settings").insert({ weekly_goal_hours: args.hours });
    if (error) throw friendlyError(error, "Não consegui salvar a meta semanal.");
    return { ok: true as const };
  },

  /**
   * Salva a contagem regressiva da própria usuária: target_exam e exam_date
   * na tabela profiles, com espelho em localStorage. Se a coluna exam_date
   * ainda não existir, grava o concurso no banco e a data só no aparelho
   * (savedLocally: true), sem perder nada.
   */
  async setExamCountdown(args: { profile: Profile; targetExam: string; examDate: string | null }) {
    const countdown: ExamCountdown = {
      targetExam: args.targetExam.trim(),
      examDate: normalizeExamDate(args.examDate),
    };
    rememberLocalCountdown(args.profile, countdown);
    if (localMode) {
      const state = readLocalState();
      state.examCountdowns = { ...state.examCountdowns, [args.profile]: countdown };
      writeLocalState(state);
      return { ok: true as const, savedLocally: true };
    }
    const userId = userIdFor(args.profile);
    const meta = PROFILES[args.profile];
    const baseRow = { id: userId, name: meta.name, theme_color: meta.color, target_exam: countdown.targetExam };
    const { error } = await supabase.from("profiles").upsert({ ...baseRow, exam_date: countdown.examDate });
    if (!error) return { ok: true as const, savedLocally: false };
    if (isMissingExamDateColumn(error)) {
      const { error: retryError } = await supabase.from("profiles").upsert(baseRow);
      if (!retryError) return { ok: true as const, savedLocally: true };
      throw friendlyError(retryError, "Não consegui salvar o concurso alvo.");
    }
    throw friendlyError(error, "Não consegui salvar a data da prova.");
  },

  /**
   * Registra um simulado na tabela mock_exams do Supabase. Se a tabela
   * ainda não existir ou a rede do preview bloquear, grava em localStorage
   * (savedLocally: true) para o registro não se perder.
   */
  async addMockExam(args: Omit<MockExam, "id" | "createdAt">) {
    if (localMode) {
      const state = readLocalState();
      const id = `local-mock-${Date.now()}`;
      state.mockExams = sortMockExams([
        { ...args, id, createdAt: new Date().toISOString() },
        ...(state.mockExams ?? []),
      ]);
      writeLocalState(state);
      return { id, savedLocally: true };
    }
    const { data, error } = await supabase
      .from("mock_exams")
      .insert(mockExamToRow(args, userIdFor(args.profile)))
      .select("id")
      .single();
    if (!error && data) return { id: str((data as Record<string, unknown>).id), savedLocally: false };
    const id = `local-mock-${Date.now()}`;
    writeLocalMockExams([{ ...args, id, createdAt: new Date().toISOString() }, ...readLocalMockExams()]);
    return { id, savedLocally: true };
  },

  async updateMockExam(args: { id: string } & Omit<MockExam, "id" | "createdAt">) {
    const { id, ...exam } = args;
    if (localMode) {
      const state = readLocalState();
      state.mockExams = sortMockExams(
        (state.mockExams ?? []).map((m) => (m.id === id ? { ...m, ...exam } : m)),
      );
      writeLocalState(state);
      return { ok: true as const, savedLocally: true };
    }
    if (id.startsWith("local-mock-")) {
      writeLocalMockExams(readLocalMockExams().map((m) => (m.id === id ? { ...m, ...exam } : m)));
      return { ok: true as const, savedLocally: true };
    }
    const { error } = await supabase
      .from("mock_exams")
      .update(mockExamToRow(exam, userIdFor(exam.profile)))
      .eq("id", id);
    if (error) {
      // Sem acesso à tabela agora: guarda a versão editada localmente com o
      // mesmo id; na leitura ela substitui a remota até a próxima edição.
      const rest = readLocalMockExams().filter((m) => m.id !== id);
      writeLocalMockExams([{ ...exam, id, createdAt: new Date().toISOString() }, ...rest]);
      return { ok: true as const, savedLocally: true };
    }
    writeLocalMockExams(readLocalMockExams().filter((m) => m.id !== id));
    return { ok: true as const, savedLocally: false };
  },

  async deleteMockExam(args: { id: string }) {
    if (localMode) {
      const state = readLocalState();
      state.mockExams = (state.mockExams ?? []).filter((m) => m.id !== args.id);
      writeLocalState(state);
      return { ok: true as const };
    }
    writeLocalMockExams(readLocalMockExams().filter((m) => m.id !== args.id));
    if (!args.id.startsWith("local-mock-")) {
      const { error } = await supabase.from("mock_exams").delete().eq("id", args.id);
      if (error) throw friendlyError(error, "Não consegui excluir o simulado.");
    }
    return { ok: true as const };
  },

  async exportData(_args: Record<string, never>) {
    const state = await getState();
    return {
      json: JSON.stringify(
        { app: "estudos-nathaly-e-camille", version: 2, exportedAt: new Date().toISOString(), ...state },
        null,
        2,
      ),
    };
  },

  async importBackup(args: { json: string }) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(args.json);
    } catch {
      throw new Error("Arquivo inválido: não é um JSON válido.");
    }
    const backup = parsed as Partial<State> | null;
    if (!backup || !Array.isArray(backup.subjects) || !Array.isArray(backup.topics)) {
      throw new Error("Backup em formato não reconhecido. Use um JSON exportado por esta plataforma.");
    }
    if (localMode) {
      const state: State = {
        subjects: backup.subjects.map((s, i) => ({
          id: String(s.id),
          profile: s.profile,
          name: s.name,
          sort: s.sort ?? i,
          weight: clampWeight(s.weight),
        })),
        topics: (backup.topics ?? []).map((t, i) => ({
          ...t,
          id: String(t.id),
          subjectId: String(t.subjectId),
          sort: t.sort ?? i,
        })),
        sessions: (backup.sessions ?? []).map((s) => ({
          ...s,
          id: String(s.id),
          topicId: s.topicId ? String(s.topicId) : null,
        })),
        errors: (backup.errors ?? []).map((e) => ({ ...e, id: String(e.id) })),
        mockExams: (backup.mockExams ?? []).map((m) => ({ ...m, id: String(m.id) })),
        weeklyGoalHours: backup.weeklyGoalHours && backup.weeklyGoalHours > 0 ? backup.weeklyGoalHours : 20,
        examCountdowns: mergeCountdowns(backup.examCountdowns, readLocalCountdowns()),
      };
      writeLocalState(state);
      return { subjects: state.subjects.length, sessions: state.sessions.length, errors: state.errors.length };
    }
    const knownIds = [...userIdByProfile.values()];
    if (knownIds.length === 0) {
      throw new Error("Entre com sua conta antes de restaurar um backup.");
    }
    for (const table of ["syllabus_topics", "study_sessions", "error_notebook"]) {
      const { error } = await supabase.from(table).delete().in("user_id", knownIds);
      if (error) throw friendlyError(error, "Não consegui limpar os dados atuais para restaurar o backup.");
    }

    const subjectById = new Map<string, { profile: Profile; name: string; weight: SubjectWeight }>();
    for (const s of backup.subjects)
      subjectById.set(String(s.id), { profile: s.profile, name: s.name, weight: clampWeight(s.weight) });
    const base = Date.now();
    const topicRows: Array<Record<string, unknown>> = [];
    const subjectsWithTopics = new Set<string>();
    (backup.topics ?? []).forEach((t, i) => {
      const subject = subjectById.get(String(t.subjectId));
      const userId = userIdByProfile.get(t.profile);
      if (!subject || !userId) return;
      subjectsWithTopics.add(String(t.subjectId));
      topicRows.push({
        user_id: userId,
        subject: subject.name,
        weight: subject.weight,
        topic: t.name,
        theory_done: t.theory,
        rev_24h: t.rev24,
        rev_7d: t.rev7,
        rev_30d: t.rev30,
        questions_done: t.questionsDone,
        questions_correct: t.questionsCorrect,
        created_at: new Date(base + i * 1000).toISOString(),
      });
    });
    for (const s of backup.subjects) {
      const userId = userIdByProfile.get(s.profile);
      if (userId && !subjectsWithTopics.has(String(s.id))) {
        topicRows.push({ user_id: userId, subject: s.name, topic: "", weight: clampWeight(s.weight) });
      }
    }
    if (topicRows.length > 0) {
      let { error } = await supabase.from("syllabus_topics").insert(topicRows);
      if (error && isMissingWeightColumn(error)) {
        for (const s of backup.subjects) {
          rememberLocalWeight(subjectId(s.profile, s.name), clampWeight(s.weight));
        }
        const withoutWeight = topicRows.map(({ weight: _weight, ...rest }) => rest);
        ({ error } = await supabase.from("syllabus_topics").insert(withoutWeight));
      }
      if (error) throw friendlyError(error, "Não consegui restaurar o edital do backup.");
    }

    const sessionRows = (backup.sessions ?? [])
      .filter((s) => userIdByProfile.has(s.profile))
      .map((s) => ({
        user_id: userIdByProfile.get(s.profile),
        subject: s.subjectName,
        topic: s.topicName,
        category: s.category,
        duration_minutes: s.minutes,
        questions_done: s.questions,
        questions_correct: s.correct,
        notes: withCheers(s.source === "gran" && !s.notes ? GRAN_NOTE : s.notes, s.cheers),
        created_at: s.createdAt,
      }));
    if (sessionRows.length > 0) {
      const { error } = await supabase.from("study_sessions").insert(sessionRows);
      if (error) throw friendlyError(error, "Não consegui restaurar as sessões do backup.");
    }

    const errorRows = (backup.errors ?? [])
      .filter((e) => userIdByProfile.has(e.profile))
      .map((e) => ({
        user_id: userIdByProfile.get(e.profile),
        subject: e.subjectName,
        statement: e.summary,
        error_reason: e.reason,
        correct_answer: e.answer,
        mastered: e.mastered,
        created_at: e.createdAt,
      }));
    if (errorRows.length > 0) {
      const { error } = await supabase.from("error_notebook").insert(errorRows);
      if (error) throw friendlyError(error, "Não consegui restaurar o caderno de erros do backup.");
    }

    const mockExamRows = (backup.mockExams ?? [])
      .filter((m) => userIdByProfile.has(m.profile))
      .map((m) => mockExamToRow(m, userIdByProfile.get(m.profile) ?? ""));
    if (mockExamRows.length > 0) {
      const { error } = await supabase.from("mock_exams").insert(mockExamRows);
      if (error) {
        // Tabela indisponível: os simulados do backup ficam em localStorage.
        writeLocalMockExams([
          ...(backup.mockExams ?? []).map((m) => ({ ...m, id: `local-mock-${m.id}` })),
          ...readLocalMockExams(),
        ]);
      }
    }

    if (backup.weeklyGoalHours) {
      await api.setWeeklyGoal({ hours: backup.weeklyGoalHours }).catch(() => undefined);
    }
    return {
      subjects: backup.subjects.length,
      sessions: sessionRows.length,
      errors: errorRows.length,
    };
  },
};

export function currentSelfProfile(): Profile | null {
  return selfProfile;
}
