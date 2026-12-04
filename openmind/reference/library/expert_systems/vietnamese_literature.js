import { VietnameseLiteratureSpecialistNetwork } from "../knowledge_systems/vietnamese_literature/specialists.js";

const EXPERT_DOMAINS = Object.freeze({
  literature:"Literature Knowledge Retrieval",
  poetics:"Poetics and Literary Dictionary",
  knowledge:"Literary Knowledge Graph",
  history:"Literary Author and Historical Context",
  analysis:"Literary Text Analysis",
  "khuc-tan-thuong":"Poetry Surface Observation",
  "goi-mo":"Reflective Literary Questions",
  character:"Literary Character Research",
  comparison:"Literary Work Comparison",
  translation:"Literary Translation",
  fortune:"Literary Reflection"
});

export function registerVietnameseLiteratureExperts({ registry, knowledge, conversation = null } = {}) {
  if (!registry || typeof registry.register !== "function") throw new TypeError("registry must implement register()");
  const network = new VietnameseLiteratureSpecialistNetwork({ knowledge, conversation });
  const registered = [];
  for (const specialist of network.list()) {
    if (!specialist.available) continue;
    const domain = EXPERT_DOMAINS[specialist.id];
    const expertId = "vietnamese-literature-" + specialist.id;
    registry.register({
      expertInfo:{
        id:expertId,
        domain,
        description:"Existing Vietnamese literature specialist handler: " + specialist.name,
        keywords:[specialist.id, expertId]
      },
      execute:({ task, input, signal } = {}) => network.run({
        specialistId:specialist.id,
        input:input ?? { query:String(task ?? "") },
        signal
      })
    });
    registered.push(expertId);
  }
  return { network, registered };
}
