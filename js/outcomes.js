/* ============================================================
   LEARNING OUTCOMES
   One outcome statement per discipline × difficulty band — 7 × 4 = 28.

   This is what makes a session record read as education rather than
   as a scoreboard. A card's colour is not decoration: it says what
   level of thinking the question asked for, so a player who faced
   three orange nephrology cards engaged a stated, measurable outcome
   and the record can name it.

   The bands climb deliberately, in the order of the difficulty die:

     🟢 green   Recall and recognise   — day-one knowledge
     🟡 yellow  Apply                  — routine first-opinion practice
     🟠 orange  Differentiate          — the complex or ambiguous case
     🔴 red     Critically appraise    — referral-level, and its limits

   Every statement opens with a verb that can actually be evidenced,
   which is the point: the French Qualiopi framework asks for
   measurable objectives, the RCVS outcomes-based model asks what the
   learner can now do, and "played a quiz" answers neither.

   Statements are passed through I18N.t() at the point of use, so a
   French or Spanish translation can be added to js/i18n.js later
   without touching this file. Until then they read in English, which
   is the fallback the dictionary is built around.
   ============================================================ */

const Outcomes = (() => {
  'use strict';

  /* --- The bands ---------------------------------------------------- */
  /* `verb` is the short handle used in tables and on the dashboard, where
     the whole statement would not fit. `level` is the cognitive level the
     band is written to, kept next to the verb so the two can never drift. */
  const BANDS = {
    green:  { id: 'green',  verb: 'Recall and recognise',  level: 'Knowledge' },
    yellow: { id: 'yellow', verb: 'Apply',                 level: 'Application' },
    orange: { id: 'orange', verb: 'Differentiate',         level: 'Analysis' },
    red:    { id: 'red',    verb: 'Critically appraise',   level: 'Evaluation' },
  };

  /** The line a record puts above the list of outcomes. */
  const PREAMBLE = 'By taking part in this activity, the participant has engaged with the following stated learning outcomes. On completion, the participant will be better able to:';

  /* --- The 28 statements -------------------------------------------- */
  const STATEMENTS = {
    cardio: {
      green:  'Recall the normal structure, function and auscultatory landmarks of the canine and feline heart, and recognise the presenting signs of congestive heart failure.',
      yellow: 'Apply current staging and first-line management to degenerative mitral valve disease and feline cardiomyopathy, selecting appropriate diagnostics and interpreting routine thoracic radiographs and ECG traces.',
      orange: 'Differentiate arrhythmias and less common congenital or acquired cardiac disease from their clinical, radiographic and electrocardiographic findings, and justify a revised plan when first-line therapy fails.',
      red:    'Critically appraise the evidence underpinning contemporary cardiac therapeutics and interventional options, recognising the limits of first-opinion management and the point at which referral is indicated.',
    },
    neuro: {
      green:  'Recall the functional anatomy of the nervous system and recognise the cardinal signs — seizure, ataxia, paresis, altered mentation — that identify a neurological presentation.',
      yellow: 'Apply the neurological examination to localise a lesion within the nervous system, and select appropriate first-line diagnostics and management for common seizure and spinal disorders.',
      orange: 'Differentiate the principal differentials for multifocal, progressive and paroxysmal neurological disease, and prioritise advanced imaging, CSF analysis and treatment where the presentation is ambiguous.',
      red:    'Critically appraise the investigation and management of uncommon inflammatory, degenerative and neoplastic neurological disease, recognising prognostic limits and when onward referral better serves the patient.',
    },
    infect: {
      green:  'Recall the principal infectious agents of dogs and cats, their routes of transmission, and the core vaccination and preventive measures that reduce risk across a practice population.',
      yellow: 'Apply appropriate diagnostic testing and first-line therapy to common infectious presentations, interpreting serology and PCR results in the light of vaccination status and clinical signs.',
      orange: 'Differentiate atypical, vector-borne and imported infectious disease from its clinical and laboratory findings, and justify treatment, isolation and public health action where zoonotic risk exists.',
      red:    'Critically appraise antimicrobial selection, resistance and treatment failure in complex infectious disease, recognising the limits of available testing and the demands of antimicrobial stewardship.',
    },
    git: {
      green:  'Recall the normal structure and function of the gastrointestinal tract, liver and pancreas, and recognise the signs that distinguish upper from lower gastrointestinal disease.',
      yellow: 'Apply a structured diagnostic approach to acute and chronic vomiting, diarrhoea and weight loss, selecting appropriate imaging, laboratory testing and dietary or medical management.',
      orange: 'Differentiate the causes of chronic enteropathy, hepatobiliary and pancreatic disease from overlapping clinical and laboratory findings, and justify biopsy, surgery or immunosuppressive therapy.',
      red:    'Critically appraise the investigation and long-term management of refractory gastrointestinal and hepatic disease, recognising when a treatment trial has failed and further investigation or referral is indicated.',
    },
    nephro: {
      green:  'Recall renal and lower urinary tract anatomy and physiology, and recognise the clinical signs and routine laboratory changes that indicate urinary disease.',
      yellow: 'Apply IRIS staging to chronic kidney disease and interpret urinalysis, proteinuria and blood pressure findings to select appropriate dietary, antihypertensive and supportive management.',
      orange: 'Differentiate acute kidney injury from decompensated chronic disease, and prioritise fluid, electrolyte and obstructive management in the azotaemic, hyperkalaemic or anuric patient.',
      red:    'Critically appraise the advanced management of renal and ureteral disease, including glomerular disease, extracorporeal therapy and interventional options, recognising the limits of first-opinion care.',
    },
    endo: {
      green:  'Recall the principal endocrine glands, the hormones they produce, and the classic presenting signs of the common endocrinopathies of dogs and cats.',
      yellow: 'Apply appropriate screening and confirmatory testing for diabetes mellitus, hypothyroidism and hyperthyroidism, and initiate and monitor first-line treatment.',
      orange: 'Differentiate hyperadrenocorticism, hypoadrenocorticism and their mimics where test results are equivocal or concurrent illness confounds them, and justify the next diagnostic or therapeutic step.',
      red:    'Critically appraise the management of unstable, atypical and concurrent endocrine disease, recognising the limitations of endocrine testing and the point at which specialist input is required.',
    },
    emergency: {
      green:  'Recall the primary survey and recognise the signs of shock, respiratory distress and cardiovascular collapse that identify a patient needing immediate intervention.',
      yellow: 'Apply triage, fluid resuscitation, oxygen therapy and analgesia to the common emergency presentations, selecting and interpreting appropriate point-of-care diagnostics.',
      orange: 'Differentiate the causes of the collapsed, dyspnoeic or haemorrhaging patient under time pressure, and prioritise stabilisation, transfusion and emergency surgical decision-making.',
      red:    'Critically appraise the management of the complex critical patient — cardiopulmonary resuscitation, ventilation and multi-organ dysfunction — recognising prognostic limits and the ethics of continuing care.',
    },
  };

  /* --- Reading them out --------------------------------------------- */

  /** The statement for one discipline at one band, translated if the
      dictionary has it. Returns null for a pair that does not exist,
      rather than an empty string that would print as a blank bullet. */
  function get(category, difficulty) {
    const row = STATEMENTS[category];
    const s = row && row[difficulty];
    return s ? I18N.t(s) : null;
  }

  function band(difficulty) {
    const b = BANDS[difficulty];
    return b ? { ...b, verb: I18N.t(b.verb), level: I18N.t(b.level) } : null;
  }

  function preamble() { return I18N.t(PREAMBLE); }

  /** Every outcome engaged by a list of {category, difficulty} entries,
      deduplicated and returned in the game's own order — disciplines as
      js/config.js lists them, bands easy to very hard. A person who saw
      four cardiology cards at three different colours engaged three
      outcomes, not four, and the record should say three. */
  function coveredBy(entries) {
    const seen = new Set((entries || []).map((e) => `${e.category}/${e.difficulty}`));
    const out = [];
    for (const c of CATEGORY_IDS) {
      for (const d of DIFFICULTY_IDS) {
        if (!seen.has(`${c}/${d}`)) continue;
        const text = get(c, d);
        if (text) out.push({ category: c, difficulty: d, text });
      }
    }
    return out;
  }

  /** All 28, for the setup screen and for anyone who wants to read the
      syllabus before buying it. */
  function all() {
    return coveredBy(
      CATEGORY_IDS.flatMap((c) => DIFFICULTY_IDS.map((d) => ({ category: c, difficulty: d })))
    );
  }

  function count() { return CATEGORY_IDS.length * DIFFICULTY_IDS.length; }

  return { get, band, BANDS, preamble, coveredBy, all, count, STATEMENTS };
})();
