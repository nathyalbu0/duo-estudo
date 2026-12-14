/**
 * Extração de texto de PDF no navegador com pdfjs-dist.
 *
 * A biblioteca e o worker são carregados via CDN (versão fixada) em tempo de
 * execução: o bundle fechado da plataforma recusa o código do pdfjs-dist
 * embutido (ele contém eval), e o worker externo evita configuração de
 * bundler. Se o ambiente bloquear o acesso externo, a extração falha com
 * uma mensagem clara e a usuária pode usar a aba "Colar Texto do Edital".
 * O arquivo nunca sai do aparelho.
 *
 * Editais longos (50, 70 páginas ou mais): a extração é página a página,
 * liberando a thread da interface a cada poucas páginas para a tela não
 * travar e o progresso ("página X de Y") continuar andando. Uma página
 * defeituosa é pulada em vez de derrubar o documento inteiro.
 */

const PDFJS_VERSION = "4.2.67";
const PDFJS_CDN = `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.mjs`;
const PDFJS_WORKER_CDN = `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`;

interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  hasEOL?: boolean;
}

interface PdfPage {
  getTextContent: () => Promise<{ items: unknown[] }>;
  cleanup: () => void;
}

interface PdfDocument {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
}

interface PdfJsLib {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (params: {
    data: Uint8Array;
    standardFontDataUrl: string;
    cMapUrl: string;
    cMapPacked: boolean;
    disableFontFace: boolean;
  }) => { promise: Promise<PdfDocument> };
}

let pdfjsPromise: Promise<PdfJsLib> | null = null;

function loadPdfJs(): Promise<PdfJsLib> {
  if (!pdfjsPromise) {
    const url: string = PDFJS_CDN;
    pdfjsPromise = (import(/* @vite-ignore */ url) as Promise<PdfJsLib>)
      .then((pdfjs) => {
        pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
        return pdfjs;
      })
      .catch((err: unknown) => {
        pdfjsPromise = null;
        throw new Error(
          "não consegui carregar o leitor de PDF (pdfjs-dist via CDN). " +
            "Se este preview bloqueia acesso externo, cole o texto do conteúdo programático na aba ao lado" +
            (err instanceof Error && err.message ? ` (${err.message})` : ""),
        );
      });
  }
  return pdfjsPromise;
}

function isTextItem(item: unknown): item is PdfTextItem {
  return (
    typeof item === "object" &&
    item !== null &&
    "str" in item &&
    typeof (item as PdfTextItem).str === "string" &&
    Array.isArray((item as PdfTextItem).transform)
  );
}

/** Reconstrói as linhas de uma página a partir dos itens de texto. */
function pageToLines(items: PdfTextItem[]): string[] {
  const lines: string[] = [];
  let current = "";
  let currentY: number | null = null;
  let lastEndX = 0;

  const flush = () => {
    const line = current.replace(/\s+/g, " ").trim();
    if (line) lines.push(line);
    current = "";
    currentY = null;
    lastEndX = 0;
  };

  for (const item of items) {
    const x = item.transform[4] ?? 0;
    const y = item.transform[5] ?? 0;
    if (currentY !== null && Math.abs(y - currentY) > 2) flush();
    if (currentY === null) currentY = y;
    const str = item.str;
    if (str) {
      const gap = x - lastEndX;
      const needsSpace =
        current.length > 0 &&
        !current.endsWith(" ") &&
        !str.startsWith(" ") &&
        !/^[,.;:!?%)\]]/.test(str) &&
        gap > 1;
      current += (needsSpace ? " " : "") + str;
      lastEndX = x + (item.width ?? 0);
    }
    if (item.hasEOL) flush();
  }
  flush();
  return lines;
}

export async function extractPdfText(
  file: File,
  onProgress?: (page: number, totalPages: number) => void,
): Promise<string> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({
    data,
    // Fontes padrão e mapas de caracteres da mesma versão, via CDN: sem
    // isso, editais com fontes não embutidas podem extrair texto falho.
    standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/standard_fonts/`,
    cMapUrl: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
    cMapPacked: true,
    // Só precisamos do texto, não de renderizar: sem carregar fontes na tela.
    disableFontFace: true,
  }).promise;
  try {
    // Teto alto de propósito: editais de 50–70 páginas (ou mais) são o caso
    // comum aqui, não a exceção.
    const totalPages = Math.min(pdf.numPages, 400);
    const pages: string[] = [];
    let failedPages = 0;
    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      onProgress?.(pageNumber, totalPages);
      try {
        const page = await pdf.getPage(pageNumber);
        try {
          const content = await page.getTextContent();
          const items: PdfTextItem[] = content.items.flatMap((item) => (isTextItem(item) ? [item] : []));
          pages.push(pageToLines(items).join("\n"));
        } finally {
          page.cleanup();
        }
      } catch {
        // Uma página quebrada não pode custar o edital inteiro de 70 páginas.
        failedPages += 1;
        pages.push("");
      }
      // Respiro para a interface: sem isso, um PDF longo congela a tela e o
      // contador de progresso para de atualizar no meio da leitura.
      if (pageNumber % 5 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    if (failedPages > 0 && failedPages >= totalPages) {
      throw new Error("nenhuma página do PDF pôde ser lida");
    }
    return pages.join("\n");
  } finally {
    await pdf.destroy().catch(() => undefined);
  }
}

/**
 * Parser inteligente de edital: recebe o texto extraído do PDF (ou colado
 * pela usuária) e devolve matérias + tópicos detectados.
 *
 * Estratégia:
 *  1. Localiza a seção de conteúdo programático ("Conteúdo Programático",
 *     "Conhecimentos Gerais / Específicos", "Programa das Provas"...) e
 *     tenta analisar a partir de cada ocorrência, ficando com o resultado
 *     mais rico (o sumário também cita a seção, mas não rende matérias).
 *  2. Identifica títulos de disciplina: linhas em caixa alta, cabeçalhos
 *     numerados ("1. LÍNGUA PORTUGUESA:") ou com dois-pontos
 *     ("Direito Constitucional: ..."), além de disciplinas conhecidas.
 *  3. Quebra o corpo de cada disciplina em tópicos pelos subitens
 *     numerados (1.1, 1.2, 2.), letras (a), b)), pontos e vírgulas e,
 *     quando não há marcadores, por linhas/pontos finais.
 */

export interface ParsedSubject {
  name: string;
  topics: string[];
}

const SECTION_PATTERNS: RegExp[] = [
  /conte[úu]do\s+program[áa]tico/i,
  /conhecimentos\s+(gerais|espec[íi]ficos|b[áa]sicos)/i,
  /programa\s+das?\s+provas?/i,
  /conte[úu]do\s+das?\s+provas?/i,
  /disciplinas?\s+e\s+conte[úu]dos?/i,
];

/** Linhas que encerram a seção de conteúdo (quando já achamos matérias). */
const END_PATTERNS: RegExp[] = [
  /^bibliografia/i,
  /^refer[êe]ncias\s+bibliogr[áa]ficas/i,
  /^disposi[çc][õo]es\s+finais/i,
  /^das?\s+disposi[çc][õo]es\s+finais/i,
];

/** Divisores de seção que não são matérias. */
const DIVIDER_PATTERNS: RegExp[] = [
  /^conhecimentos?\s+(gerais|espec[íi]ficos|b[áa]sicos)\b/i,
  /^conte[úu]do\s+program[áa]tico\b/i,
  /^programa\s+das?\s+provas?\b/i,
  /^anexo\b/i,
  /^cargo\b/i,
  /^emprego\b/i,
  /^fun[çc][ãa]o\b/i,
  /^prova\s+(objetiva|discursiva|pr[áa]tica)\b/i,
  /^quadro\s+de\s+provas?\b/i,
  /^edital\b/i,
];

/** Disciplinas comuns, para reconhecer cabeçalhos em caixa mista sem ":". */
const KNOWN_SUBJECTS = [
  "língua portuguesa",
  "português",
  "matemática",
  "raciocínio lógico",
  "raciocínio lógico-matemático",
  "informática",
  "noções de informática",
  "tecnologia da informação",
  "direito constitucional",
  "noções de direito constitucional",
  "direito administrativo",
  "noções de direito administrativo",
  "direito penal",
  "direito processual penal",
  "direito civil",
  "direito processual civil",
  "direito do trabalho",
  "direito processual do trabalho",
  "direito tributário",
  "direito previdenciário",
  "direitos humanos",
  "administração",
  "administração pública",
  "administração geral",
  "gestão de pessoas",
  "contabilidade",
  "contabilidade geral",
  "economia",
  "atualidades",
  "conhecimentos gerais",
  "ética no serviço público",
  "legislação",
  "arquivologia",
  "biblioteconomia",
  "enfermagem",
  "biomedicina",
  "análises clínicas",
  "engenharia de software",
  "banco de dados",
  "redes de computadores",
  "segurança da informação",
  "sistemas operacionais",
  "programação",
  "governança de ti",
  "língua inglesa",
  "inglês",
  "língua espanhola",
  "espanhol",
  "história",
  "geografia",
  "física",
  "química",
  "biologia",
  "redação",
];

function normalizeKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const SMALL_WORDS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "à", "ao", "em", "para", "com"]);
const ACRONYMS = new Set(["ti", "trt", "tst", "stf", "stj", "lgpd", "sql", "html", "css", "ii", "iii", "iv"]);

/** "LÍNGUA PORTUGUESA" -> "Língua Portuguesa"; mantém caixa mista como está. */
export function prettifySubjectName(raw: string): string {
  const name = raw.replace(/\s+/g, " ").trim();
  const letters = name.replace(/[^A-Za-zÀ-Úà-ú]/g, "");
  const upper = letters.replace(/[^A-ZÀ-Ú]/g, "").length;
  if (letters.length === 0 || upper / letters.length < 0.8) return name;
  return name
    .toLowerCase()
    .split(" ")
    .map((word, i) => {
      const bare = word.replace(/[^a-zà-ú]/g, "");
      if (ACRONYMS.has(bare)) return word.toUpperCase();
      if (i > 0 && SMALL_WORDS.has(bare)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function cleanTopic(raw: string): string {
  let topic = raw.replace(/\s+/g, " ").trim();
  topic = topic.replace(/^[•·\-–—*]+\s*/, "");
  topic = topic.replace(/^\d+(?:\.\d+)*[.)]?\s+/, "");
  topic = topic.replace(/^[a-z]\)\s+/i, "");
  topic = topic.replace(/^[;:,.]+\s*/, "").replace(/[;:.]+$/, "").trim();
  if (topic.length > 0) topic = topic.charAt(0).toUpperCase() + topic.slice(1);
  return topic;
}

function isUsefulTopic(topic: string): boolean {
  if (topic.length < 3 || topic.length > 320) return false;
  if (!/[A-Za-zÀ-ú]{3}/.test(topic)) return false;
  // Resíduos de cabeçalho/rodapé do PDF.
  if (/^p[áa]gina\s+\d+/i.test(topic)) return false;
  if (/^\d+\s*(de|\/)\s*\d+$/.test(topic)) return false;
  return true;
}

interface Heading {
  name: string;
  rest: string;
}

/**
 * Tenta reconhecer uma linha como título de disciplina.
 * Devolve o nome limpo e o restante da linha (tópicos que vêm após ":").
 */
function detectHeading(line: string): Heading | null {
  const trimmed = line.replace(/\s+/g, " ").trim();
  if (trimmed.length < 3) return null;
  if (DIVIDER_PATTERNS.some((p) => p.test(trimmed))) return null;
  if (/^\d+$/.test(trimmed)) return null; // número de página

  // Remove numeração inicial: "1.", "1.1", "I -", "1)" etc.
  const numbered = trimmed.match(/^(?:\d+(?:\.\d+)*[.)]?|[IVX]{1,4}\s*[-–.)])\s+(.*)$/);
  const body = numbered?.[1] ?? trimmed;
  if (DIVIDER_PATTERNS.some((p) => p.test(body))) return null;

  const colonIdx = body.indexOf(":");
  const beforeColon = colonIdx > 0 ? body.slice(0, colonIdx).trim() : "";
  const afterColon = colonIdx > 0 ? body.slice(colonIdx + 1).trim() : "";

  const letters = body.replace(/[^A-Za-zÀ-Úà-ú]/g, "");
  const upperRatio = letters.length ? letters.replace(/[^A-ZÀ-Ú]/g, "").length / letters.length : 0;
  const wordCount = body.split(" ").length;

  // 1) Cabeçalho com dois-pontos: "LÍNGUA PORTUGUESA: 1. ..." ou
  //    "Direito Constitucional: princípios; atos..." — o trecho antes do
  //    ":" precisa ser curto e parecer nome de matéria (sem verbos longos).
  if (beforeColon && beforeColon.length >= 3 && beforeColon.length <= 70) {
    const beforeWords = beforeColon.split(" ").length;
    const beforeLetters = beforeColon.replace(/[^A-Za-zÀ-Úà-ú]/g, "");
    const beforeUpper = beforeLetters.length
      ? beforeLetters.replace(/[^A-ZÀ-Ú]/g, "").length / beforeLetters.length
      : 0;
    const known = KNOWN_SUBJECTS.some((s) => normalizeKey(beforeColon).startsWith(normalizeKey(s)));
    // O restante da linha precisa parecer lista de tópicos (marcadores ou
    // ponto e vírgula), senão é só um tópico com dois-pontos no meio
    // ("SQL: SELECT, JOINs e agregações" dentro de Banco de Dados).
    const restLooksLikeTopics =
      afterColon === "" ||
      afterColon.includes(";") ||
      /^\d+(?:\.\d+)*[.)]?\s/.test(afterColon) ||
      /^[a-z]\)\s/.test(afterColon);
    if (
      beforeColon.length >= 5 &&
      (known ||
        (beforeUpper >= 0.85 && beforeWords >= 2) ||
        (restLooksLikeTopics && (beforeUpper >= 0.7 || beforeWords <= 6)))
    ) {
      return { name: prettifySubjectName(beforeColon), rest: afterColon };
    }
  }

  // 2) Linha em caixa alta (título clássico de edital), curta e sem ponto final.
  if (
    upperRatio >= 0.85 &&
    letters.length >= 4 &&
    wordCount <= 9 &&
    body.length <= 80 &&
    !/[.;]$/.test(body) &&
    !/\d{2}\/\d{2}/.test(body)
  ) {
    return { name: prettifySubjectName(body.replace(/[:\-–—]+$/, "").trim()), rest: "" };
  }

  // 3) Disciplina conhecida sozinha na linha (caixa mista, com ou sem número),
  //    admitindo complemento curto: "Banco de Dados e SQL".
  const key = normalizeKey(body.replace(/[:\-–—]+$/, ""));
  if (
    body.length <= 70 &&
    KNOWN_SUBJECTS.some((s) => {
      const knownKey = normalizeKey(s);
      return key === knownKey || (key.startsWith(`${knownKey} `) && wordCount <= knownKey.split(" ").length + 3);
    })
  ) {
    return { name: prettifySubjectName(body.replace(/[:\-–—]+$/, "").trim()), rest: "" };
  }

  return null;
}

interface Marker {
  index: number;
  end: number;
  kind: "dotted" | "plain" | "letter";
  major: number;
  minor: number;
}

/** Marcadores de subitem plausíveis e em sequência (1.1, 1.2... / 1., 2... / a), b)...). */
function findMarkers(text: string): Marker[] {
  const candidates: Marker[] = [];
  const dotted = /(?:^|[\s;])(\d{1,2})\.(\d{1,2})(?:\.\d{1,2})?[.)]?\s+(?=[A-ZÀ-Úa-zà-ú])/g;
  for (const m of text.matchAll(dotted)) {
    const major = Number(m[1]);
    const minor = Number(m[2]);
    // "Lei 8.112" / "art. 37" não são itens: item começa em 1.x e cresce.
    if (major < 1 || major > 40 || minor < 1 || minor > 60) continue;
    candidates.push({
      index: m.index + m[0].indexOf(m[1] ?? ""),
      end: m.index + m[0].length,
      kind: "dotted",
      major,
      minor,
    });
  }
  const plain = /(?:^|[\s;])(\d{1,2})[.)]\s+(?=[A-ZÀ-Ú])/g;
  for (const m of text.matchAll(plain)) {
    const major = Number(m[1]);
    if (major < 1 || major > 60) continue;
    candidates.push({
      index: m.index + m[0].indexOf(m[1] ?? ""),
      end: m.index + m[0].length,
      kind: "plain",
      major,
      minor: 0,
    });
  }
  const letter = /(?:^|[\s;])([a-z])\)\s+(?=[A-ZÀ-Úa-zà-ú])/g;
  for (const m of text.matchAll(letter)) {
    candidates.push({
      index: m.index + m[0].indexOf(m[1] ?? ""),
      end: m.index + m[0].length,
      kind: "letter",
      major: (m[1] ?? "a").charCodeAt(0) - 96,
      minor: 0,
    });
  }

  candidates.sort((a, b) => a.index - b.index);

  // Fica com a sequência mais longa e coerente de um mesmo tipo de marcador:
  // começa perto de 1 (ou 1.1 / a) e só aceita o próximo número esperado
  // (tolerando um salto de um, para itens que o PDF comeu).
  let best: Marker[] = [];
  for (const kind of ["dotted", "plain", "letter"] as const) {
    const ofKind = candidates.filter((c) => c.kind === kind);
    for (let start = 0; start < ofKind.length; start++) {
      const first = ofKind[start];
      if (!first) continue;
      if (kind === "dotted" ? first.minor > 2 : first.major > 2) continue;
      const seq: Marker[] = [first];
      let expectedMajor = first.major;
      let expectedMinor = first.minor;
      for (let i = start + 1; i < ofKind.length; i++) {
        const c = ofKind[i];
        if (!c) continue;
        if (kind === "dotted") {
          const sameMajorNext = c.major === expectedMajor && c.minor === expectedMinor + 1;
          const nextMajor = c.major === expectedMajor + 1 && c.minor === 1;
          const skipOne = c.major === expectedMajor && c.minor === expectedMinor + 2;
          if (sameMajorNext || nextMajor || skipOne) {
            seq.push(c);
            expectedMajor = c.major;
            expectedMinor = c.minor;
          }
        } else if (c.major === expectedMajor + 1 || c.major === expectedMajor + 2) {
          seq.push(c);
          expectedMajor = c.major;
        }
      }
      if (seq.length > best.length) best = seq;
    }
  }
  return best.length >= 2 ? best : [];
}

/** Divide um trecho em frases-tópico por ". " sem quebrar abreviações. */
function splitSentences(chunk: string): string[] {
  const abbrev = /^(art|nº|no|dr|dra|sr|sra|fls|pág|pag|ex|etc|obs|inc|par)$/i;
  const parts: string[] = [];
  let start = 0;
  const re = /\.\s+(?=[A-ZÀ-Ú])/g;
  for (const m of chunk.matchAll(re)) {
    const before = chunk.slice(start, m.index).trim();
    const lastWord = before.split(" ").pop() ?? "";
    if (abbrev.test(lastWord) || /^[A-ZÀ-Ú]$/.test(lastWord)) continue;
    parts.push(before);
    start = m.index + m[0].length;
  }
  parts.push(chunk.slice(start).trim());
  return parts.filter(Boolean);
}

function splitBodyIntoTopics(lines: string[]): string[] {
  const rawText = lines.join("\n").trim();
  if (!rawText) return [];
  const flat = rawText.replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ").trim();

  let chunks: string[] = [];
  const markers = findMarkers(flat);
  if (markers.length >= 2) {
    for (let i = 0; i < markers.length; i++) {
      const marker = markers[i];
      if (!marker) continue;
      const next = markers[i + 1];
      chunks.push(flat.slice(marker.end, next ? next.index : undefined));
    }
    // Texto antes do primeiro marcador pode ser um tópico introdutório.
    const first = markers[0];
    if (first && first.index > 8) chunks.unshift(flat.slice(0, first.index));
  } else if ((flat.match(/;/g) ?? []).length >= 2) {
    chunks = flat.split(";");
  } else {
    // Sem marcadores: cada linha é um tópico, juntando continuações que
    // começam em minúscula (quebra de linha do PDF no meio do tópico).
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const prev = chunks[chunks.length - 1];
      if (prev && /^[a-zà-ú]/.test(trimmed) && !/[.;:]$/.test(prev.trim())) {
        chunks[chunks.length - 1] = `${prev} ${trimmed}`;
      } else {
        chunks.push(trimmed);
      }
    }
    if (chunks.length <= 1 && flat.includes(". ")) chunks = splitSentences(flat);
  }

  const topics: string[] = [];
  const seen = new Set<string>();
  for (const chunk of chunks) {
    // Dentro de cada item ainda pode haver ";" separando subtópicos.
    const pieces = chunk.includes(";") ? chunk.split(";") : [chunk];
    for (const piece of pieces) {
      const subPieces =
        piece.length > 220 || (markers.length < 2 && piece.length > 60 && /\.\s+[A-ZÀ-Ú]/.test(piece))
          ? splitSentences(piece)
          : [piece];
      for (const sub of subPieces) {
        const topic = cleanTopic(sub);
        if (!isUsefulTopic(topic)) continue;
        const key = normalizeKey(topic);
        if (seen.has(key)) continue;
        seen.add(key);
        topics.push(topic);
      }
    }
  }
  return topics;
}

interface RawSubject {
  name: string;
  lines: string[];
}

function parseFromLines(lines: string[]): ParsedSubject[] {
  const raw: RawSubject[] = [];
  let current: RawSubject | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (current && raw.length > 0 && END_PATTERNS.some((p) => p.test(trimmed))) break;
    if (DIVIDER_PATTERNS.some((p) => p.test(trimmed))) {
      current = null;
      continue;
    }
    const heading = detectHeading(trimmed);
    if (heading) {
      current = { name: heading.name, lines: heading.rest ? [heading.rest] : [] };
      raw.push(current);
      continue;
    }
    if (current) current.lines.push(trimmed);
  }

  // Mescla matérias repetidas (ex.: mesma disciplina em dois cargos).
  const merged = new Map<string, ParsedSubject>();
  for (const entry of raw) {
    const topics = splitBodyIntoTopics(entry.lines);
    const key = normalizeKey(entry.name);
    const prev = merged.get(key);
    if (prev) {
      const seen = new Set(prev.topics.map(normalizeKey));
      for (const topic of topics) {
        if (!seen.has(normalizeKey(topic))) prev.topics.push(topic);
      }
    } else {
      merged.set(key, { name: entry.name, topics });
    }
  }

  // Descarta "matérias" sem nenhum tópico quando há outras com tópicos
  // (geralmente são títulos de cargo/seção que escaparam do filtro).
  const all = [...merged.values()];
  const withTopics = all.filter((s) => s.topics.length > 0);
  return withTopics.length > 0 ? withTopics : all;
}

function score(subjects: ParsedSubject[]): number {
  const topics = subjects.reduce((acc, s) => acc + s.topics.length, 0);
  return subjects.length * 3 + topics;
}

/**
 * Analisa o texto do edital e devolve as matérias/tópicos detectados.
 * Tenta a partir de cada menção à seção de conteúdo programático e também
 * o texto inteiro, ficando com o resultado mais completo.
 */
export function parseEditalText(text: string): ParsedSubject[] {
  const cleaned = text
    .replace(/\r\n?/g, "\n")
    .replace(/­/g, "")
    .replace(/[ \t]+/g, " ");
  const lines = cleaned.split("\n");

  const starts = new Set<number>([0]);
  lines.forEach((line, i) => {
    if (SECTION_PATTERNS.some((p) => p.test(line)) && line.trim().length < 120) {
      starts.add(i);
    }
  });

  let bestSection: ParsedSubject[] = [];
  let bestSectionScore = -1;
  for (const start of starts) {
    if (start === 0) continue;
    const subjects = parseFromLines(lines.slice(start));
    const value = score(subjects);
    if (value > bestSectionScore) {
      bestSection = subjects;
      bestSectionScore = value;
    }
  }
  const whole = parseFromLines(lines);
  // Havendo seção de conteúdo programático com matérias, ela manda: o texto
  // inteiro só vence se render muito mais (seção citada só no sumário, por
  // exemplo, mas aí a análise a partir dela já inclui o conteúdo real).
  if (bestSection.length > 0 && score(whole) <= bestSectionScore * 1.5) return bestSection;
  return whole;
}
