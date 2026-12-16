import type { Profile, SubjectWeight } from "../types";
import { BASE_COMMON_EXTRA_TOPICS, BASE_COMMON_SUBJECTS, DPDF_SUBJECTS } from "./dpdfPlan";

/**
 * Editais iniciais padrão, semeados uma única vez por usuária quando ela
 * ainda não tem matérias: DPDF (Desenvolvimento de Sistemas) para a
 * Nathaly, TRT 8ª Região (+ Biomedicina e Administração) para a Camille.
 * Tudo é editável/excluível na interface. O terceiro item da tupla é o
 * Peso na Prova (1/2/3) da disciplina.
 */
export const SEED_SYLLABUS: Record<Profile, Array<[string, string[], SubjectWeight?]>> = {
  camille: [
    ["Língua Portuguesa", ["Interpretação e compreensão de textos", "Classes de palavras e sintaxe", "Concordância verbal e nominal", "Regência, crase e pontuação"]],
    ["Raciocínio Lógico-Matemático", ["Proposições, conectivos e tabelas-verdade", "Porcentagem, razão e proporção", "Sequências e progressões", "Probabilidade e análise combinatória"]],
    ["Noções de Direito Constitucional", ["Direitos e garantias fundamentais (art. 5º)", "Organização do Estado e dos Poderes", "Administração pública na CF (art. 37)", "Poder Judiciário e Justiça do Trabalho"]],
    ["Noções de Direito Administrativo", ["Princípios e atos administrativos", "Poderes administrativos e abuso de poder", "Agentes públicos e regime jurídico", "Licitações e contratos (Lei 14.133/2021)"]],
    ["Direito do Trabalho", ["Contrato de trabalho e relação de emprego", "Jornada, intervalos e repouso semanal", "Férias, 13º salário e FGTS", "Verbas rescisórias e aviso prévio"]],
    ["Direito Processual do Trabalho", ["Competência e organização da Justiça do Trabalho", "Petição inicial, audiência e defesa", "Provas e sentença trabalhista", "Recursos trabalhistas e execução"]],
    ["Biomedicina", ["Análises clínicas e laboratoriais", "Microbiologia e parasitologia", "Bioquímica e hematologia", "Biossegurança e controle de qualidade"]],
    ["Administração", ["Funções administrativas: planejar, organizar, dirigir e controlar", "Gestão de pessoas e liderança", "Gestão de processos e qualidade", "Administração pública e governança"]],
  ],
  // Trilha dupla da Nathaly (ver dpdfPlan.ts): edital verticalizado da
  // DPDF (10 disciplinas de Específicos + 7 de Básicos, pesos proporcionais
  // às questões) + base comum do CONFEF/TJDFT com Peso 1.
  nathaly: [
    ...DPDF_SUBJECTS.map(
      (subject) => [subject.name, subject.topics, subject.weight] as [string, string[], SubjectWeight],
    ),
    ...BASE_COMMON_SUBJECTS.map(
      (subject) => [subject.name, subject.topics, subject.weight] as [string, string[], SubjectWeight],
    ),
    [
      "Direito Administrativo",
      [
        "Princípios e atos administrativos",
        "Poderes administrativos",
        "Agentes públicos e regime jurídico",
        "Licitações e contratos (Lei 14.133/2021)",
        ...(BASE_COMMON_EXTRA_TOPICS["Direito Administrativo"] ?? []),
      ],
      1,
    ],
    [
      "Redes de Computadores",
      [
        "Modelo OSI e arquitetura TCP/IP",
        "Endereçamento IP, sub-redes e roteamento",
        "Protocolos: HTTP, DNS, DHCP e FTP",
        "Redes sem fio e cabeamento estruturado",
        ...(BASE_COMMON_EXTRA_TOPICS["Redes de Computadores"] ?? []),
      ],
      1,
    ],
  ],
};
