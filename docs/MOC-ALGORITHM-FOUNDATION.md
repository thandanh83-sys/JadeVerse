# Mộc Algorithm Foundation — Phase 1

## Purpose

This phase adds a reusable algorithm library before promoting algorithms into
independent Mộc cores. The library is dependency-free and does not alter the
current Store schema, Store ranking, ingestion path, or production orchestrator.

## Added algorithm families

| Module | Algorithms / capabilities | Output contract |
|---|---|---|
| `probabilistic_algorithms.py` | Bayes update, Beta-Binomial posterior, Multinomial Naive Bayes, Platt logistic calibration | Explicit probability estimates and model parameters |
| `evidence_algorithms.py` | Dependence-group likelihood fusion, evidence-ID deduplication, weighted Reciprocal Rank Fusion | Auditable selected evidence IDs and rank scores |
| `uncertainty_algorithms.py` | Binary entropy, Brier score, Wilson interval, Monte Carlo sample summary | Uncertainty and evaluation statistics |
| `test_moc_probability_algorithms.py` | Boundary, normalization, determinism and regression checks | Executable test contract |

## Epistemic and statistical safeguards

- A Bayesian posterior is conditional on the supplied prior and likelihoods; it does
  not verify the evidence or establish semantic entailment.
- Correlated observations must share a declared `dependence_group`. Fusion selects
  the strongest absolute log-likelihood-ratio signal per group rather than multiplying
  all correlated signals.
- Evidence IDs are deduplicated. The caller must provide canonical source-family and
  dependence-group identifiers; this library does not infer source independence.
- Naive Bayes probabilities are model outputs, not calibrated truth probabilities.
- Platt calibration must be fitted on labelled calibration data and evaluated on a
  separate held-out set. The code does not claim calibration merely because fitting
  completed.
- Monte Carlo summaries consume explicit caller-provided draws; no hidden randomness
  or automatic simulation assumptions are introduced.
- No algorithm writes facts into the knowledge corpus.

## Promotion path

1. Keep these algorithms as isolated, tested primitives.
2. Add capability contracts, input validation, provenance and benchmark measurements.
3. Group stable capabilities into Probabilistic, Evidence, Uncertainty and Ranking cores.
4. Integrate the cores through Cognitive Orchestrator only after compatibility and
   regression tests pass.

## Runtime constraints

Python standard library only; no LLM, external inference API, GPU, or learned weights
are required by these primitives. Logistic calibration parameters are fitted from
explicit labels and must be versioned with their dataset and evaluation report.
