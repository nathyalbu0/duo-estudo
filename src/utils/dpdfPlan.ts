import type { SubjectWeight } from "../types";

/**
 * Plano de estudos da Nathaly em trilha dupla (a pedido dela: nível
 * superior da área dela e nível médio, "o que vier é lucro"):
 *
 *  1. DPDF — Analista de Apoio à Assistência Judiciária, Informática ·
 *     Desenvolvimento de Sistemas (Instituto Access). Edital nº 1/2026
 *     consolidado, itens 9–11 e Anexo I: objetiva de 70 questões (21 de
 *     Conhecimentos Básicos com peso 1 + 49 de Específicos com peso 2 =
 *     119 pontos) e discursiva em 21/02/2027. Inscrições até 07/01/2027.
 *  2. CONFEF — Assistente Administrativo (tarde), nível médio, banca
 *     Quadrix, prova em 07/03/2027, inscrições até 11/01/2027. Objetiva de
 *     120 itens certo/errado (erro vale -1) + discursiva de atualidades.
 *     Ela não tem curso técnico em Informática, então o Técnico de TI
 *     (manhã) é só opcional/condicional ao certificado técnico na
 *     contratação — não é foco do plano.
 *  3. TJDFT — Técnico Judiciário, área administrativa (nível médio), no
 *     radar: sem edital, concurso de 2022 vencido em nov/2026 e PLOA 2027
 *     prevendo novo concurso.
 *
 * A base comum (Português, Raciocínio Lógico, Informática, Direito
 * Administrativo/Constitucional) serve aos três; os específicos de TI
 * pesam para a DPDF (e reaproveitariam no Técnico de TI opcional). Foco
 * principal na DPDF até 21/02, virada de duas semanas para o CONFEF e
 * manutenção de base para o TJDFT ao longo de 2027.
 *
 * O `weight` aqui é o Peso 1/2/3 da plataforma (prioridade de estudo),
 * proporcional às questões de cada disciplina na DPDF — não é o peso da
 * questão no edital (básicos valem 1 ponto e específicos, 2). As matérias
 * só da base comum entram com Peso 1 até a prova da DPDF, para não
 * roubarem as prioridades dela; depois de 21/02, vale subir os pesos.
 */

export const DPDF_EXAM = {
  targetExam: "DPDF — Desenvolvimento de Sistemas",
  examDate: "2027-02-21",
  registrationDeadline: "2027-01-07",
  role: "Analista de Apoio à Assistência Judiciária · Informática — Desenvolvimento de Sistemas",
  board: "Instituto Access",
  /** Meta individual da Nathaly (a meta conjunta da dupla não muda). */
  weeklyHoursGoal: 18,
  weeklyHoursMinimum: 12,
  editalUrl:
    "https://anexos-r2.selecao.net.br/uploads/422/concursos/172/anexos/ec2e7d45-d3af-41de-8ebd-065107eaf766.pdf",
} as const;

export interface DpdfSubject {
  name: string;
  block: "Específicos" | "Básicos";
  /** Questões na prova objetiva, conforme o edital (itens 10.1 e 10.5). */
  questions: number;
  /** Peso de prioridade na plataforma (1/2/3). */
  weight: SubjectWeight;
  topics: string[];
}

/** Edital verticalizado da DPDF, na ordem de prioridade de estudo. */
export const DPDF_SUBJECTS: DpdfSubject[] = [
  {
    name: "Desenvolvimento de Sistemas",
    block: "Específicos",
    questions: 8,
    weight: 3,
    topics: [
      "Fundamentos de programação e orientação a objetos",
      "Java SE (LTS), Jakarta EE, JPA, Hibernate e JDBC",
      "Spring Framework e Spring Boot",
      "HTML5, CSS3, JavaScript, TypeScript e SPA responsiva (UX/UI, usabilidade e acessibilidade)",
      "APIs REST/RESTful: HTTP/HTTPS, JSON, XML, autenticação, autorização, versionamento e documentação",
      "Integração de sistemas: serviços web, mensageria e comunicação síncrona e assíncrona",
      "Manutenção e evolução: refatoração, dependências e diagnóstico de falhas",
    ],
  },
  {
    name: "Engenharia de Software e Engenharia de Requisitos",
    block: "Específicos",
    questions: 6,
    weight: 3,
    topics: [
      "Engenharia de software: conceitos, princípios, ciclo de vida e processos",
      "Requisitos funcionais e não funcionais: levantamento, análise, especificação, validação e gerenciamento",
      "Casos de uso, histórias de usuário, critérios de aceitação, rastreabilidade e prototipação",
      "Análise e projeto orientados a objetos e UML (principais diagramas)",
      "Princípios SOLID e padrões de projeto (design patterns)",
      "Métodos ágeis: Scrum e Kanban",
      "Documentação técnica, funcional e de usuários",
    ],
  },
  {
    name: "Arquitetura de Software",
    block: "Específicos",
    questions: 5,
    weight: 3,
    topics: [
      "Cliente-servidor, camadas, MVC, SOA, microsserviços e arquitetura orientada a eventos",
      "Arquitetura web: servidores web/de aplicações, proxy reverso e balanceamento de carga",
      "Integração de aplicações, APIs e mensageria",
      "Coesão, acoplamento, escalabilidade, resiliência e tolerância a falhas",
      "Monitoramento e ajuste de desempenho (tuning) de aplicações",
      "Computação em nuvem: IaaS, PaaS e SaaS",
      "Contêineres e orquestração: Docker e conceitos de Kubernetes",
    ],
  },
  {
    name: "DevOps e Entrega de Software",
    block: "Específicos",
    questions: 5,
    weight: 3,
    topics: [
      "Git: repositórios, branching, merging e revisão de código",
      "Integração contínua, entrega e implantação contínuas (CI/CD)",
      "Pipelines de construção, testes e implantação",
      "DevOps e DevSecOps",
      "Observabilidade: logs, métricas, rastreamento e monitoramento",
    ],
  },
  {
    name: "Gestão e Governança de Tecnologia da Informação",
    block: "Específicos",
    questions: 5,
    weight: 3,
    topics: [
      "Planejamento estratégico de TI: PETI, PDTI e indicadores de desempenho",
      "Gerenciamento de projetos: PMBOK 7ª edição (princípios e domínios de desempenho)",
      "ITIL 4: conceitos, princípios orientadores e sistema de valor de serviço",
      "ITIL 4 na prática: incidentes, problemas, mudanças, configuração, disponibilidade, capacidade e continuidade",
      "COBIT 2019: conceitos, princípios, componentes e objetivos de governança e gestão",
      "Segurança e proteção de dados: acessos e privilégios, riscos e continuidade de negócios",
      "Lei de Acesso à Informação (Lei 12.527/2011) e LGPD (Lei 13.709/2018)",
    ],
  },
  {
    name: "Banco de Dados e Gestão de Dados",
    block: "Específicos",
    questions: 4,
    weight: 2,
    topics: [
      "Modelagem conceitual, lógica e física: MER, modelo relacional, normalização e integridade",
      "SQL: DDL, DML, DCL e TCL; consultas, junções, subconsultas, funções, visões, procedures e triggers",
      "Transações, controle de concorrência, índices e otimização de consultas",
      "Persistência em aplicações: JDBC, ORM, JPA e Hibernate",
      "Noções de bancos de dados NoSQL",
      "Gestão de dados: governança, qualidade, metadados, catálogo e dicionário de dados",
    ],
  },
  {
    name: "Qualidade e Testes de Software",
    block: "Específicos",
    questions: 4,
    weight: 2,
    topics: [
      "Qualidade de código: métricas, padrões, Clean Code, refatoração, dívida técnica e análise estática",
      "SonarQube",
      "Tipos de teste: unitário, integração, funcional, sistema, regressão, aceitação, desempenho e segurança",
      "Automação de testes, JUnit, testes de APIs e cobertura de código",
      "Planejamento, especificação, execução e documentação de testes",
    ],
  },
  {
    name: "Segurança da Informação e Desenvolvimento Seguro",
    block: "Específicos",
    questions: 4,
    weight: 2,
    topics: [
      "Fundamentos: confidencialidade, integridade, disponibilidade, autenticidade, ameaças, vulnerabilidades, riscos e controles",
      "Identificação, autenticação, autorização e controle de acesso",
      "Criptografia, certificados digitais e protocolos seguros",
      "Desenvolvimento seguro: SSDLC, validação de entradas, credenciais e segredos, segurança de APIs e dependências",
      "Vulnerabilidades de aplicações web e APIs: OWASP Top 10 e OWASP ASVS",
      "SAST, DAST e análise de composição de software (SCA)",
      "Gestão de segurança da informação, riscos e continuidade de negócios",
    ],
  },
  {
    name: "Documentação, Manutenção e Suporte de Sistemas",
    block: "Específicos",
    questions: 4,
    weight: 2,
    topics: [
      "Documentação técnica e funcional: sistemas, arquitetura, APIs, implantação, operação e manutenção",
      "Componentes reutilizáveis, bibliotecas, dependências e repositórios de software",
      "Manutenção, diagnóstico, correção e avaliação de desempenho de sistemas",
      "Suporte técnico, orientação e treinamento de usuários",
      "Relatórios, pareceres e documentação técnica",
    ],
  },
  {
    name: "Fiscalização de Contratos de Tecnologia da Informação",
    block: "Específicos",
    questions: 4,
    weight: 2,
    topics: [
      "Planejamento da contratação de soluções de tecnologia da informação e comunicação",
      "Seleção do fornecedor",
      "Gestão e fiscalização contratual",
      "Gerenciamento de riscos em contratações de TI",
      "Acordos de níveis de serviço (SLA) e indicadores de desempenho",
      "Lei de Licitações e Contratos (Lei 14.133/2021)",
      "IN SGD/ME nº 94/2022 e IN SEGES/ME nº 65/2021",
    ],
  },
  {
    name: "Língua Portuguesa",
    block: "Básicos",
    questions: 5,
    weight: 2,
    topics: [
      "Compreensão e interpretação de textos de gêneros variados",
      "Tipos e gêneros textuais e ortografia oficial",
      "Coesão textual: referenciação, conectores, sequenciação, tempos e modos verbais",
      "Morfossintaxe: classes de palavras, coordenação, subordinação e pontuação",
      "Concordância, regência, crase e colocação de pronomes átonos",
      "Reescrita: significação, substituição e reorganização de orações e períodos",
    ],
  },
  {
    name: "Lei Orgânica do DF e Lei Complementar Distrital nº 828/2010",
    block: "Básicos",
    questions: 4,
    weight: 1,
    topics: [
      "LODF: organização do Distrito Federal e organização dos poderes",
      "LODF: administração pública",
      "LODF arts. 114 a 116: a Defensoria Pública nas funções essenciais à justiça",
      "LC 828/2010: princípios institucionais e funções da DPDF",
      "LC 828/2010: estrutura orgânica da DPDF",
      "Assistência jurídica integral e gratuita: destinatários, direitos dos assistidos e hipóteses de atuação",
    ],
  },
  {
    name: "Regime Jurídico dos Servidores Públicos do DF",
    block: "Básicos",
    questions: 3,
    weight: 1,
    topics: [
      "LC 840/2011: carreiras, regime e jornada de trabalho",
      "LC 840/2011: direitos dos servidores",
      "LC 840/2011: deveres dos servidores",
      "LC 840/2011: regime disciplinar",
    ],
  },
  {
    name: "Lei Maria da Penha",
    block: "Básicos",
    questions: 3,
    weight: 1,
    topics: [
      "Lei 11.340/2006: disposições preliminares, conceito e formas de violência doméstica e familiar",
      "Assistência à mulher em situação de violência doméstica e familiar",
      "Atendimento pela autoridade policial",
      "Medidas protetivas de urgência",
      "Atuação do Ministério Público e da Defensoria Pública; assistência judiciária",
      "Equipe de atendimento multidisciplinar e disposições finais",
    ],
  },
  {
    name: "Conhecimentos Acerca do DF e da Política para Mulheres",
    block: "Básicos",
    questions: 2,
    weight: 1,
    topics: [
      "Realidade do DF e da RIDE: aspectos étnicos, sociais, históricos, geográficos, culturais, políticos e econômicos",
      "Plano Distrital de Política para Mulheres",
      "Lei Distrital nº 7.462/2024: proteção à mulher e igualdade de gênero na administração pública do DF",
    ],
  },
  {
    name: "Noções de Informática",
    block: "Básicos",
    questions: 2,
    weight: 1,
    topics: [
      "Sistemas operacionais e ambiente de trabalho; organização e gerenciamento de arquivos",
      "Edição de textos, planilhas e apresentações",
      "Navegadores e correio eletrônico",
      "Segurança da informação: cópias de segurança, códigos maliciosos e phishing",
      "Processo administrativo eletrônico, assinatura eletrônica e noções da LGPD",
    ],
  },
  {
    name: "Noções de Primeiros Socorros",
    block: "Básicos",
    questions: 2,
    weight: 1,
    topics: [
      "Princípios básicos e procedimentos iniciais em situações de emergência",
      "Avaliação e segurança da vítima",
      "Suporte básico de vida",
      "Desmaios, engasgos, hemorragias, ferimentos, queimaduras, fraturas, convulsões, intoxicações e acidentes",
      "Acionamento dos serviços de emergência",
    ],
  },
];

export type ContestId = "DPDF" | "CONFEF" | "TJDFT";

export interface ExamTarget {
  id: ContestId;
  name: string;
  role: string;
  status: string;
  board: string;
  examDate: string | null;
  registrationDeadline: string | null;
  salary: string;
  detail: string;
  /** Aviso que precisa de confirmação dela (ex.: requisito do cargo). */
  warning?: string;
}

/** Os três alvos do plano, na ordem da sequência de provas. */
export const EXAM_TARGETS: ExamTarget[] = [
  {
    id: "DPDF",
    name: "DPDF",
    role: "Analista · Informática — Desenvolvimento de Sistemas (nível superior)",
    status: "Edital aberto · foco principal",
    board: "Instituto Access",
    examDate: "2027-02-21",
    registrationDeadline: "2027-01-07",
    salary: "R$ 11.514,95 + R$ 1.701,41 de auxílio-alimentação",
    detail:
      "1 vaga imediata + 50 de cadastro de reserva. Objetiva de 70 questões de manhã (4h30) e discursiva à tarde (3h).",
  },
  {
    id: "CONFEF",
    name: "CONFEF",
    role: "Assistente Administrativo (tarde) · nível médio",
    status: "Edital aberto · segundo alvo",
    board: "Instituto Quadrix",
    examDate: "2027-03-07",
    registrationDeadline: "2027-01-11",
    salary: "R$ 4.240 · 10 vagas imediatas + 90 de cadastro de reserva",
    detail:
      "Brasília, CLT, 40h, só ensino médio. Básicos: Português, Raciocínio Lógico-Matemático e Noções de Informática; complementares de legislação/ética; específicos de Administração, Redação Oficial, Protocolo/Arquivologia, Licitações e Materiais/Patrimônio. Objetiva de 120 itens certo/errado (erro vale -1, branco vale 0) + discursiva de atualidades de 20 a 30 linhas, em 4h. Taxa de R$ 60.",
    warning:
      "Técnico de TI (manhã, R$ 5.615, 1 + 49 CR) é só opcional: ele pede curso técnico em Informática, que você não tem. Só vale disputar se o certificado técnico puder ser apresentado na contratação — o foco do plano é o Assistente Administrativo.",
  },
  {
    id: "TJDFT",
    name: "TJDFT",
    role: "Técnico Judiciário · área administrativa (nível médio)",
    status: "Previsto para 2027 · sem edital ainda",
    board: "A definir (2022 foi FGV)",
    examDate: null,
    registrationDeadline: null,
    salary: "Inicial de ~R$ 9.776,71",
    detail:
      "O concurso de 2022 perdeu a validade em novembro de 2026 e o orçamento de 2027 (PLOA) prevê novo concurso. Por enquanto é manutenção da base comum, sem tirar tempo da DPDF e do CONFEF.",
  },
];

/**
 * Quais concursos cada disciplina atende (para as etiquetas na tela do
 * plano). Disciplina da DPDF sem entrada aqui atende só à DPDF.
 */
export const SUBJECT_CONTESTS: Record<string, ContestId[]> = {
  "Desenvolvimento de Sistemas": ["DPDF"],
  "Engenharia de Software e Engenharia de Requisitos": ["DPDF"],
  "Arquitetura de Software": ["DPDF", "CONFEF"],
  "DevOps e Entrega de Software": ["DPDF", "CONFEF"],
  "Gestão e Governança de Tecnologia da Informação": ["DPDF", "CONFEF"],
  "Banco de Dados e Gestão de Dados": ["DPDF", "CONFEF"],
  "Qualidade e Testes de Software": ["DPDF", "CONFEF"],
  "Segurança da Informação e Desenvolvimento Seguro": ["DPDF", "CONFEF"],
  "Documentação, Manutenção e Suporte de Sistemas": ["DPDF", "CONFEF"],
  "Fiscalização de Contratos de Tecnologia da Informação": ["DPDF", "CONFEF"],
  "Língua Portuguesa": ["DPDF", "CONFEF", "TJDFT"],
  "Noções de Informática": ["DPDF", "CONFEF", "TJDFT"],
  "Raciocínio Lógico e Matemática": ["CONFEF", "TJDFT"],
  "Direito Administrativo": ["CONFEF", "TJDFT"],
  "Direito Constitucional": ["CONFEF", "TJDFT"],
  "Redes de Computadores": ["CONFEF"],
  "Noções de Administração e Arquivologia": ["CONFEF", "TJDFT"],
};

export interface BaseSubject {
  name: string;
  weight: SubjectWeight;
  topics: string[];
  contests: ContestId[];
  note: string;
}

/**
 * Base comum da trilha dupla: matérias que não caem na DPDF (ou caem de
 * outro jeito), mas são o coração do CONFEF e do TJDFT. Entram no edital
 * dela com Peso 1 até 21/02/2027 — presença garantida no rodízio, sem
 * roubar a prioridade dos específicos da DPDF.
 */
export const BASE_COMMON_SUBJECTS: BaseSubject[] = [
  {
    name: "Raciocínio Lógico e Matemática",
    weight: 1,
    contests: ["CONFEF", "TJDFT"],
    note: "Básicos do CONFEF (40 itens com Português e Informática/Inglês) e base do TJDFT.",
    topics: [
      "Lógica proposicional: proposições, conectivos e tabelas-verdade",
      "Porcentagem, razão, proporção e regra de três",
      "Análise combinatória e probabilidade",
      "Sequências, progressões e estatística básica",
      "Matemática financeira: juros simples e compostos",
    ],
  },
  {
    name: "Direito Constitucional",
    weight: 1,
    contests: ["CONFEF", "TJDFT"],
    note: "Complementares do CONFEF (princípios do art. 37) e específico do TJDFT.",
    topics: [
      "Direitos e garantias fundamentais (art. 5º)",
      "Organização do Estado e dos Poderes",
      "Administração pública na CF: princípios do art. 37 e servidores públicos",
      "Poder Judiciário e funções essenciais à justiça",
    ],
  },
  {
    name: "Noções de Administração e Arquivologia",
    weight: 1,
    contests: ["CONFEF", "TJDFT"],
    note: "Específicos do Assistente Administrativo do CONFEF e gestão pública do TJDFT.",
    topics: [
      "Noções de Administração e atendimento ao público",
      "Redação oficial",
      "Protocolo e arquivologia",
      "Noções de licitações e contratos",
      "Administração de materiais e patrimônio",
    ],
  },
];

/**
 * Tópicos que entram nas matérias que ela já tinha (Direito Administrativo
 * e Redes de Computadores) para cobrir CONFEF/TJDFT, sem duplicar o que
 * já existe.
 */
export const BASE_COMMON_EXTRA_TOPICS: Record<string, string[]> = {
  "Direito Administrativo": [
    "Legislação e ética na administração pública: Improbidade (Lei 8.429/1992) e Processo Administrativo Federal (Lei 9.784/1999)",
    "Lei de Acesso à Informação (Lei 12.527/2011) e LGPD (Lei 13.709/2018)",
    "Legislação do sistema CONFEF/CREFs: Lei 9.696/1998 e Regimento Interno do CONFEF",
  ],
  "Redes de Computadores": [
    "Segurança da informação e controle de acesso em redes",
    "Suporte a redes, identidades e ferramentas colaborativas",
  ],
};

/** Matéria-sinal de que a trilha dupla (base comum) já foi aplicada. */
export const BASE_COMMON_MARKER = "Raciocínio Lógico e Matemática";

/**
 * Matérias genéricas que a Nathaly já tinha e que correspondem a uma
 * disciplina da DPDF: são renomeadas no lugar, preservando tópicos,
 * marcações e questões já lançadas.
 */
export const DPDF_SUBJECT_RENAMES: Array<[string, string]> = [
  ["Engenharia de Software", "Engenharia de Software e Engenharia de Requisitos"],
  ["Banco de Dados e SQL", "Banco de Dados e Gestão de Dados"],
  ["Segurança da Informação", "Segurança da Informação e Desenvolvimento Seguro"],
];

/**
 * Matérias que ela já tinha e que não caem na DPDF, mas são base comum do
 * CONFEF/TJDFT (Redes como apoio de TI, Direito Administrativo para os
 * complementares e para o TJDFT): ficam no edital dela com Peso 1, sem
 * apagar nada. O sufixo só aparece se o plano DPDF for aplicado sem a
 * trilha dupla; com a base comum, o nome volta ao normal.
 */
export const DPDF_OFF_SYLLABUS_SUFFIX = " (fora do edital DPDF)";
export const DPDF_OFF_SYLLABUS_SUBJECTS = ["Redes de Computadores", "Direito Administrativo"];

/** Matéria-sinal de que o plano já foi aplicado (não existe no edital genérico). */
export const DPDF_APPLIED_MARKER = "Fiscalização de Contratos de Tecnologia da Informação";

export interface DpdfPhase {
  id: string;
  title: string;
  period: string;
  /** Início e fim (YYYY-MM-DD) para destacar a fase atual. */
  from: string;
  to: string;
  goal: string;
  bullets: string[];
}

export const DPDF_PHASES: DpdfPhase[] = [
  {
    id: "base",
    title: "Fase 1 · Base",
    period: "dezembro até 4 de janeiro",
    from: "2026-12-16",
    to: "2027-01-04",
    goal: "Passar uma vez pelos específicos de maior peso e destravar os básicos de lei seca.",
    bullets: [
      "Prioridade total: Desenvolvimento de Sistemas (8 questões), Engenharia de Software e Requisitos (6) e o trio de 5 questões — Arquitetura, DevOps e Gestão/Governança.",
      "Teoria enxuta + questões logo em seguida, no mesmo bloco: nada de só assistir aula.",
      "Português 1x por semana e lei seca dos básicos em blocos curtos (LODF/LC 828, LC 840 e Maria da Penha).",
      "Semana de Natal e Ano Novo em ritmo leve: revisão, questões e lei seca — sem tentar compensar depois.",
      "Inscrições: DPDF até 7 de janeiro (foto e certidão de nada-consta criminal separadas antes) e CONFEF Assistente Administrativo até 11 de janeiro.",
      "Base comum em doses pequenas desde já (Português, Raciocínio Lógico, Direito Administrativo/Constitucional): é o mesmo estudo para CONFEF e TJDFT, sem tirar o foco da DPDF.",
    ],
  },
  {
    id: "aprofundamento",
    title: "Fase 2 · Aprofundamento e questões",
    period: "5 a 31 de janeiro",
    from: "2027-01-05",
    to: "2027-01-31",
    goal: "Rodízio completo das 17 disciplinas, com a maior parte do tempo em questões da banca.",
    bullets: [
      "Cerca de 60% do tempo em questões (Instituto Access e provas de TI de bancas parecidas), sempre corrigindo pelo Caderno de Erros.",
      "Simulado toda semana, no sábado, e correção no mesmo dia ou no domingo.",
      "Discursiva 1x por semana: alternar uma dissertação de atualidade (até 30 linhas) com 3 questões específicas (até 20 linhas cada), cronometradas.",
      "Revisões de 24h, 7d e 30d do edital verticalizado em dia — é o que segura o conteúdo até fevereiro.",
      "Básicos em rodízio curto toda semana: são 21 pontos e o mínimo é 50% no bloco, sem zerar Português.",
    ],
  },
  {
    id: "reta-final",
    title: "Fase 3 · Reta final",
    period: "1º a 20 de fevereiro",
    from: "2027-02-01",
    to: "2027-02-20",
    goal: "Revisar, simular no formato real e chegar descansada no dia 21.",
    bullets: [
      "Dois simulados completos no formato da prova: objetiva de manhã (4h30) e discursiva à tarde (3h), nos sábados 6 e 13 de fevereiro.",
      "Revisão só pelo Caderno de Erros, resumos e lei seca dos básicos — conteúdo novo só se for lacuna grave.",
      "15 de fevereiro: conferir o Cartão de Confirmação de Inscrição (local e horários dos dois turnos).",
      "Última semana leve e véspera de descanso: separar documento, caneta preta/azul transparente e o trajeto até o local.",
      "21 de fevereiro: objetiva pela manhã e discursiva à tarde — faltar a um dos turnos elimina.",
    ],
  },
  {
    id: "virada-confef",
    title: "Fase 4 · Virada para o CONFEF",
    period: "22 de fevereiro a 6 de março",
    from: "2027-02-22",
    to: "2027-03-06",
    goal: "Duas semanas para trocar a chave: o que você estudou de TI e de base comum vira prova do CONFEF.",
    bullets: [
      "Descansar 1 ou 2 dias depois da DPDF. Depois, revisão de básicos do Assistente (Português, Raciocínio Lógico-Matemático e Noções de Informática) e dos complementares (legislação e ética, Lei 9.696/1998 e Regimento do CONFEF).",
      "Específicos do Assistente Administrativo: Administração e atendimento ao público, Redação Oficial, Protocolo/Arquivologia, Licitações e Contratos e Materiais/Patrimônio. O Técnico de TI da manhã continua só opcional, condicionado ao certificado técnico na contratação.",
      "Treinar no formato Quadrix: itens certo/errado com erro valendo -1. Em branco vale 0, então só marcar com convicção.",
      "Discursiva de atualidades de 20 a 30 linhas, 2x nessas duas semanas.",
      "2 de março: conferir local e horário. 7 de março: Assistente Administrativo à tarde (Técnico de TI de manhã só se o requisito do certificado fechar).",
    ],
  },
  {
    id: "manutencao-tjdft",
    title: "Fase 5 · Manutenção para o TJDFT",
    period: "a partir de 8 de março de 2027",
    from: "2027-03-08",
    to: "2027-12-31",
    goal: "Segurar a base comum em ritmo sustentável até sair o edital do TJDFT.",
    bullets: [
      "Rodízio leve da base comum (Português, Raciocínio Lógico, Informática, Direito Constitucional e Administrativo) com questões toda semana.",
      "Entrar nos específicos do Técnico Administrativo que ainda não vieram: noções de Direito Civil, Processual Civil, Penal e Processual Penal, e gestão de pessoas/pública.",
      "Acompanhar o TJDFT: quando o edital sair, o plano vira reta final com a base já pronta.",
      "Se alguma nomeação vier antes (DPDF ou CONFEF), o que vier é lucro — e o estudo continua de onde parou.",
    ],
  },
];

export interface DpdfWeekDay {
  day: string;
  hours: string;
  focus: string;
  detail: string;
}

/** Rodízio semanal: 2h30 nos dias úteis + sábado e domingo = ~19h/semana. */
export const DPDF_WEEK: DpdfWeekDay[] = [
  {
    day: "Segunda",
    hours: "2h30",
    focus: "Desenvolvimento de Sistemas",
    detail: "A disciplina que mais cai (8 questões, Peso 3): teoria do tópico + questões no mesmo bloco.",
  },
  {
    day: "Terça",
    hours: "2h30",
    focus: "Engenharia de Software e Requisitos + Língua Portuguesa",
    detail: "1h30 de Engenharia/Requisitos (6 questões) e 1h de Português com questões de interpretação e gramática.",
  },
  {
    day: "Quarta",
    hours: "2h30",
    focus: "Arquitetura de Software + DevOps",
    detail: "1h30 + 1h, alternando a ordem a cada semana. As duas valem 5 questões cada.",
  },
  {
    day: "Quinta",
    hours: "2h30",
    focus: "Gestão/Governança + Fiscalização + base comum de Direito",
    detail: "45min de Gestão/Governança, 45min de Fiscalização e 1h de base comum em rodízio: lei seca da DPDF (LODF/LC 828, LC 840, Maria da Penha) alternando com Direito Administrativo/Constitucional do CONFEF e do TJDFT.",
  },
  {
    day: "Sexta",
    hours: "2h30",
    focus: "Específicos de 4 questões + base comum",
    detail: "1h30 de dois específicos de 4 questões em rodízio (Banco de Dados, Qualidade/Testes, Segurança/Dev Seguro, Documentação/Manutenção) e 1h de base comum: Raciocínio Lógico, Informática ou Administração/Arquivologia, alternando.",
  },
  {
    day: "Sábado",
    hours: "4h",
    focus: "Simulado ou bloco de questões + correção",
    detail: "A partir de janeiro, simulado semanal no Gran no formato da próxima prova (DPDF até fevereiro; depois da virada, certo/errado do CONFEF). Em dezembro, bloco de questões da semana. Correção pelo Caderno de Erros e, no fim do bloco, importar o relatório semanal do Gran em Foco & Erros > Gran Cursos.",
  },
  {
    day: "Domingo",
    hours: "2h",
    focus: "Discursiva + revisão da semana",
    detail: "1h15 de discursiva cronometrada (dissertação ou 3 questões, alternando) e 45min de revisão + básicos curtos (DF/Mulheres, Informática e Primeiros Socorros em rodízio).",
  },
];

export interface DpdfMilestone {
  id: string;
  date: string;
  /** Rótulo no lugar da data, quando ela ainda não existe (TJDFT). */
  dateLabel?: string;
  label: string;
  detail: string;
}

export const DPDF_MILESTONES: DpdfMilestone[] = [
  {
    id: "inscricao",
    date: "2027-01-07",
    label: "Inscrição da DPDF feita até 7 de janeiro",
    detail: "Pelo site do Instituto Access, com foto recente e certidão de nada-consta criminal do TJDFT enviadas; taxa de R$ 110 paga até 8 de janeiro.",
  },
  {
    id: "inscricao-confef",
    date: "2027-01-11",
    label: "Inscrição do CONFEF feita até 11 de janeiro",
    detail: "Pelo site do Instituto Quadrix, até as 23h: Assistente Administrativo (tarde, só ensino médio), taxa de R$ 60, boleto até 12 de janeiro. O Técnico de TI da manhã é opcional e condicionado ao certificado técnico na contratação.",
  },
  {
    id: "simulados-janeiro",
    date: "2027-01-09",
    label: "Simulados semanais a partir de janeiro",
    detail: "Todo sábado, com correção pelo Caderno de Erros e registro na aba Simulados & Discursiva.",
  },
  {
    id: "discursiva-semanal",
    date: "2027-01-10",
    label: "Treino de discursiva 1x por semana",
    detail: "Alternar dissertação de atualidade (30 linhas, 20 pontos) e 3 questões específicas (20 linhas, 10 pontos cada), sempre cronometrado.",
  },
  {
    id: "simulados-completos",
    date: "2027-02-13",
    label: "Simulados completos em 6 e 13 de fevereiro",
    detail: "Objetiva de manhã (4h30) e discursiva à tarde (3h), no mesmo dia, como na prova.",
  },
  {
    id: "cartao",
    date: "2027-02-15",
    label: "Conferir local de prova em 15 de fevereiro",
    detail: "Cartão de Confirmação de Inscrição na Área do Candidato do Instituto Access, com local e horários dos dois turnos.",
  },
  {
    id: "prova",
    date: "2027-02-21",
    label: "Prova da DPDF em 21 de fevereiro de 2027",
    detail: "Objetiva pela manhã (70 questões, 4h30) e discursiva à tarde (3h), no Distrito Federal.",
  },
  {
    id: "cartao-confef",
    date: "2027-03-02",
    label: "Conferir locais do CONFEF em 2 de março",
    detail: "Locais e horários dos dois turnos no site do Instituto Quadrix.",
  },
  {
    id: "prova-confef",
    date: "2027-03-07",
    label: "Provas do CONFEF em 7 de março de 2027",
    detail: "Assistente Administrativo à tarde, no Distrito Federal. Objetiva certo/errado (erro vale -1) + discursiva de atualidades, 4h no total.",
  },
  {
    id: "edital-tjdft",
    date: "2027-12-31",
    dateLabel: "ao longo de 2027",
    label: "Acompanhar o edital do TJDFT",
    detail: "Sem edital ainda: validade de 2022 vencida em novembro de 2026 e PLOA 2027 prevendo novo concurso. Manter a base comum até o edital sair.",
  },
];

/** Fase do plano em que a data cai (null antes do plano ou depois da prova). */
export function currentDpdfPhase(now = new Date()): DpdfPhase | null {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return DPDF_PHASES.find((phase) => today >= phase.from && today <= phase.to) ?? null;
}
