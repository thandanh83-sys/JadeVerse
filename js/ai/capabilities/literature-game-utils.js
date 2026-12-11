import { LITERATURE_GAME_OPTION_KEYS } from "./literature-game-catalog.js";

export const clean = value => typeof value === "string" ? value.trim() : "";
export const list = value => Array.isArray(value) ? value.filter(item => item != null && String(item).trim()).map(item => typeof item === "string" ? item.trim() : item) : [];
export const normalize = value => clean(String(value ?? "")).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").toLocaleLowerCase("vi").replace(/[^a-z0-9]+/g," ").trim();
export const unique = values => [...new Map(values.map(value => [normalize(value), value])).values()].filter(value => normalize(value));
export const pick = (values, random) => values.length ? values[Math.min(values.length - 1, Math.floor(random() * values.length))] : null;
export const shuffle = (values, random) => {
  const output = [...values];
  for (let i=output.length-1;i>0;i-=1) {
    const j=Math.floor(random()*(i+1));
    [output[i],output[j]]=[output[j],output[i]];
  }
  return output;
};
export const seededRandom = seed => {
  let value = 2166136261;
  for (const char of String(seed)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export function hasPublicDomainText(record) {
  return record?.copyrightStatus === "public-domain";
}

export function recordId(record) {
  return clean(String(record?.id ?? ""));
}

export function makeOptions(correct, pool, random) {
  const wrong = shuffle(unique(pool).filter(value => normalize(value) !== normalize(correct)), random).slice(0, 3);
  if (!clean(String(correct ?? "")) || wrong.length !== 3) return null;
  const values = shuffle([String(correct), ...wrong.map(String)], random);
  return Object.fromEntries(LITERATURE_GAME_OPTION_KEYS.map((key, index) => [key, values[index]]));
}

export function sourceRef(work, field, value) {
  return { id: recordId(work), group: "tinh-hoa", field, value };
}

export function resultQuestion({
  mode, kind = "choice", prompt, options = null, answer = null,
  explanation = "", evidence = [], work = null, interaction = null, difficulty = "easy"
}) {
  return {
    mode, kind, prompt, options, answer, explanation, difficulty,
    evidence: evidence.filter(Boolean),
    sourceIds: [...new Set(evidence.filter(Boolean).map(item => item.id))],
    workId: work ? recordId(work) : null,
    interaction
  };
}

export function publicEvidence(evidence = []) {
  return (Array.isArray(evidence) ? evidence : []).filter(Boolean).map(item => ({
    id: item.id,
    group: item.group,
    field: item.field
  }));
}
