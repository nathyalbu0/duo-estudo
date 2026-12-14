import type { Profile } from "../types";

/**
 * Editais iniciais padrão, semeados uma única vez por usuária quando ela
 * ainda não tem matérias: TI para a Nathaly, TRT 8ª Região (+ Biomedicina e
 * Administração) para a Camille. Tudo é editável/excluível na interface.
 */
export const SEED_SYLLABUS: Record<Profile, Array<[string, string[]]>> = {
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
  nathaly: [
    ["Engenharia de Software", ["Ciclo de vida e modelos de processo (cascata, incremental)", "Metodologias ágeis: Scrum e Kanban", "Requisitos funcionais e não funcionais", "Testes de software e qualidade"]],
    ["Banco de Dados e SQL", ["Modelagem relacional e normalização", "SQL: SELECT, JOINs e agregações", "Transações, ACID e controle de concorrência", "Índices e otimização de consultas"]],
    ["Redes de Computadores", ["Modelo OSI e arquitetura TCP/IP", "Endereçamento IP, sub-redes e roteamento", "Protocolos: HTTP, DNS, DHCP e FTP", "Redes sem fio e cabeamento estruturado"]],
    ["Segurança da Informação", ["Princípios: confidencialidade, integridade e disponibilidade", "Criptografia simétrica, assimétrica e certificados", "Malwares, phishing e engenharia social", "LGPD e políticas de segurança"]],
    ["Língua Portuguesa", ["Interpretação e compreensão de textos", "Sintaxe: termos da oração e período composto", "Concordância, regência e crase", "Ortografia, acentuação e pontuação"]],
    ["Direito Administrativo", ["Princípios e atos administrativos", "Poderes administrativos", "Agentes públicos: Lei 8.112/1990", "Licitações e contratos (Lei 14.133/2021)"]],
  ],
};


/** Contador de incentivos gravado na nota da sessão (sem coluna própria). */
