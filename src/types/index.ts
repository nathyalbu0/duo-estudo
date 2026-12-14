/**
 * Tipos centrais da DuoEstudo.
 *
 * O estado da plataforma é montado a partir das tabelas do Supabase
 * (profiles, syllabus_topics, study_sessions, error_notebook, duo_settings,
 * mock_exams). As matérias são derivadas do campo `subject` de
 * syllabus_topics, por isso o id da matéria codifica perfil + nome
 * ("nathaly::Banco de Dados e SQL").
 */

/** Quem está usando a plataforma: define dados, cor e edital de cada uma. */
export type Profile = "nathaly" | "camille";

/** Peso da disciplina na prova: 1 (leve), 2 (médio) ou 3 (alto). */
export type SubjectWeight = 1 | 2 | 3;

/** Disciplina do edital verticalizado (derivada de syllabus_topics). */
export interface Subject {
  id: string;
  profile: Profile;
  name: string;
  sort: number;
  /** Peso na prova (coluna `weight` de syllabus_topics; padrão 1). */
  weight: SubjectWeight;
}

/** Tópico do edital com teoria, revisões espaçadas e desempenho em questões. */
export interface SyllabusTopic {
  id: string;
  subjectId: string;
  profile: Profile;
  name: string;
  theory: boolean;
  rev24: boolean;
  rev7: boolean;
  rev30: boolean;
  theoryAt: string | null;
  questionsDone: number;
  questionsCorrect: number;
  sort: number;
}

/** Sessão de estudo registrada (cronômetro, manual ou importada do Gran). */
export interface StudySession {
  id: string;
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
  cheers: number;
  createdAt: string;
}

/** Questão errada registrada no Caderno de Erros. */
export interface ErrorNote {
  id: string;
  profile: Profile;
  subjectName: string;
  summary: string;
  reason: string;
  answer: string;
  mastered: boolean;
  createdAt: string;
}

/** Simulado realizado, com objetiva e discursiva/redação opcional. */
export interface MockExam {
  id: string;
  profile: Profile;
  name: string;
  bank: string;
  /** Data da realização, "YYYY-MM-DD". */
  date: string;
  objectiveScore: number;
  objectiveMax: number;
  /** Redação/discursiva opcional: null quando não houve ou ainda não saiu a nota. */
  essayScore: number | null;
  essayMax: number | null;
  durationMinutes: number;
  notes: string;
  createdAt: string;
}

/** Contagem regressiva para a prova de uma usuária. */
export interface ExamCountdown {
  /** Concurso/cargo alvo (coluna target_exam de profiles). */
  targetExam: string;
  /** Data prevista da prova, "YYYY-MM-DD" (coluna exam_date de profiles). */
  examDate: string | null;
}

/** Configurações conjuntas da dupla (tabela duo_settings). */
export interface DuoSettings {
  weeklyGoalHours: number;
}

/** Estado completo da plataforma, como as telas consomem. */
export interface DuoState {
  subjects: Subject[];
  topics: SyllabusTopic[];
  sessions: StudySession[];
  errors: ErrorNote[];
  mockExams: MockExam[];
  weeklyGoalHours: number;
  /** Contagem regressiva para a prova de cada uma. */
  examCountdowns: Record<Profile, ExamCountdown>;
}

/** Revisão espaçada vencida ou para hoje. */
export interface PendingReview {
  topic: SyllabusTopic;
  subjectName: string;
  stage: "rev24" | "rev7" | "rev30";
  label: string;
  dueAt: Date;
  overdueDays: number;
}

/** Prioridade calculada de um tópico (Peso × Acerto × Revisões). */
export interface TopicPriority {
  topic: SyllabusTopic;
  subject: Subject;
  weight: SubjectWeight;
  /** Índice de urgência: maior = estudar antes. */
  score: number;
  /** Crítico = revisão vencida/para hoje ou Peso 2–3 com acerto < 70% (ou sem questões e sem teoria). */
  critical: boolean;
  /** Tag discreta exibida só nos tópicos críticos; null nos demais. */
  tag: string | null;
  /** Motivo curto da recomendação ("Peso 3 • 60% de acerto", "Revisão de 7d vencida"). */
  reason: string;
  /** Taxa de acerto do tópico (0–100); null sem questões resolvidas. */
  accuracy: number | null;
  review: PendingReview | null;
  /** Categoria sugerida ao focar neste tópico no cronômetro. */
  category: string;
}

/** Linha de desempenho importada do Gran Cursos. */
export interface GranRow {
  subject: string;
  questions: number;
  correct: number;
}

/* Aliases curtos usados pelas telas. */
export type Topic = SyllabusTopic;
export type Session = StudySession;
export type State = DuoState;
