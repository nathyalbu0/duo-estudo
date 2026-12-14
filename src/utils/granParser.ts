import type { GranRow } from "../types";
import { pct } from "./format";

// ---------- Importador Gran Cursos ----------

function cleanSubject(raw: string): string {
  return raw
    .replace(/[|•·\-–—:;]+$/g, "")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADER_WORDS = ["disciplina", "matéria", "materia", "assunto", "questões", "questoes", "acertos", "total", "desempenho", "%"];

/**
 * Parser tolerante para texto colado do painel do Gran Questões ou CSV.
 * Aceita formatos como:
 *  - "Direito do Trabalho; 25; 21" / "Direito do Trabalho,25,21,84%"
 *  - "Direito do Trabalho 25 questões 21 acertos (84%)"
 *  - "Direito do Trabalho 84% 25 questões" (acertos calculados pelo %)
 */
export function parseGranText(text: string): GranRow[] {
  const rows: GranRow[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  for (const line of lines) {
    const lower = line.toLowerCase();
    const numbers = line.match(/\d+(?:[.,]\d+)?/g)?.map((n) => Number(n.replace(",", "."))) ?? [];
    if (numbers.length === 0) continue;
    // pula cabeçalhos sem números úteis de questões
    if (HEADER_WORDS.some((w) => lower.startsWith(w)) && numbers.length < 2) continue;

    const percentMatch = line.match(/(\d+(?:[.,]\d+)?)\s*%/);
    const percent = percentMatch?.[1] ? Number(percentMatch[1].replace(",", ".")) : null;

    // matéria = texto antes do primeiro número ou separador
    const firstNumberIdx = line.search(/\d/);
    let subject = cleanSubject(firstNumberIdx > 0 ? line.slice(0, firstNumberIdx) : line.split(/[;,|\t]/)[0] ?? "");
    if (!subject || subject.length < 3) {
      const parts = line.split(/[;,|\t]/).map((p) => p.trim());
      subject = cleanSubject(parts.find((p) => /[a-zà-ú]/i.test(p) && !/\d/.test(p)) ?? "");
    }
    if (!subject || subject.length < 3) continue;
    if (HEADER_WORDS.includes(subject.toLowerCase())) continue;

    const ints = numbers.filter((n) => Number.isInteger(n) && n !== percent);
    let questions = 0;
    let correct = 0;

    const qMatch = line.match(/(\d+)\s*(?:quest|resolvidas|feitas|total)/i);
    const cMatch = line.match(/(\d+)\s*(?:acertos|certas|corretas)/i);

    if (qMatch?.[1]) questions = Number(qMatch[1]);
    if (cMatch?.[1]) correct = Number(cMatch[1]);

    if (questions === 0 && ints.length >= 2) {
      // convenção CSV: total, acertos (nessa ordem); se invertido, o maior é o total
      const [a = 0, b = 0] = ints;
      questions = Math.max(a, b);
      correct = Math.min(a, b);
      if (percent !== null && Math.abs(pct(correct, questions) - percent) > 3) {
        correct = Math.round((questions * percent) / 100);
      }
    } else if (questions === 0 && ints.length === 1) {
      questions = ints[0] ?? 0;
      if (percent !== null) correct = Math.round((questions * percent) / 100);
    } else if (correct === 0 && percent !== null && questions > 0) {
      correct = Math.round((questions * percent) / 100);
    }

    if (questions > 0) {
      rows.push({ subject, questions, correct: Math.min(correct, questions) });
    }
  }

  // consolida matérias repetidas
  const merged = new Map<string, GranRow>();
  for (const row of rows) {
    const key = row.subject.toLowerCase();
    const prev = merged.get(key);
    if (prev) {
      prev.questions += row.questions;
      prev.correct += row.correct;
    } else {
      merged.set(key, { ...row });
    }
  }
  return [...merged.values()];
}

export const GRAN_BOOKMARKLET = `javascript:(()=>{const linhas=document.body.innerText.split('\\n').map(l=>l.trim()).filter(l=>/\\d/.test(l)&&/%|quest|acerto/i.test(l));const texto=linhas.join('\\n');navigator.clipboard.writeText(texto).then(()=>alert('Desempenho copiado! Cole na aba Gran Cursos da plataforma. Linhas: '+linhas.length)).catch(()=>prompt('Copie o texto abaixo:',texto));})();`;
