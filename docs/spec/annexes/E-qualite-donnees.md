# Annexe E — Qualité des données de la banque

Commit `3aac157`. Rapport calculé, à relire par un·e vétérinaire avant l’import dans la nouvelle application.

## Résumé

| Contrôle | Cartes |
|---|---:|
| Banque après corrections | 1429 |
| Corrections appliquées | 44 |
| Corrections ignorées (énoncé d’origine changé) | 0 |
| Cartes retirées | 0 |
| Ouvertes / Vrai-Faux / QCM (EN) | 1016 / 222 / 191 |
| Traductions FR relues / machine / périmées / absentes | 126 / 1303 / 0 / 0 |
| Traductions ES relues / machine / périmées / absentes | 126 / 1303 / 0 / 0 |
| Type ou bonne réponse différent selon la langue | 12 |
| QCM : bonne réponse à vérifier en priorité | 26 |
| Plusieurs « ? » non lus comme des options | 13 |
| « True or false » sans verdict dans la réponse | 2 |
| Doublons d’énoncé | 1 |
| Réponse absente | 0 |
| Réponse très courte (normal si c’est un chiffre, à vérifier sinon) | 1 |
| Question très courte | 1 |
| Barrées dans Notion (~~) mais toujours distribuées | 17 |
| Autre balisage résiduel | 1 |

## Le type ou la bonne réponse change selon la langue

Le jeu relit les options à partir du texte de chaque langue. Ces cartes n’ont donc pas la même mécanique, ou pas la même bonne réponse, en anglais et en traduction.

- `infect-0477` (type_es_differe) — Where do haemotropic mycoplasma live: Within the cytoplasm of lymphocytes? On the surface of erythrocytes? Or inside endothelial cells of blood vessels?
- `git-0635` (type_fr_differe) — Inclusion of the neck and thorax during a head CT scan allow for detection of metastatic lesions <2mm in diameter? <5mm in diameter? Or 8mm in diameter?
- `git-0731` (nb_options_fr_differe, nb_options_es_differe) — What is the most common serum biochemical abnormality in dogs with intestinal lymphoma: Hypoalbuminaemia? Hypercalcemia? Or Hyperbilirubinemia
- `nephro-0824` (type_fr_differe, type_es_differe) — Which biochemical marker is thought to allow for earlier detection of renal disease: Creatinine? SMDA? urea?
- `nephro-0871` (type_fr_differe, type_es_differe) — In which part of the kidney do leptospira most commonly replicate? in the renal tubules? In the renal medulla? Or in the loop of henle?
- `nephro-0875` (type_es_differe) — True or false? Unilateral ureteral obstruction will cause signs of post-renal azotaemia even if the other kidney is perfectly healthy.
- `nephro-0915` (type_es_differe) — When should serum phosphate concentrations be reassessed after starting a new diet? 1-2 weeks later? 4-6 weeks later? or 8-10 weeks later?
- `nephro-0932` (type_es_differe) — When should mildly stable hypertensive cats and dogs be rechecked respectively after initiating anti-hypertensive therapy: 2 days later? 7-10 days later? Or 1 month later?
- `nephro-0989` (type_fr_differe) — You find a uroliths in an adult neutered male dog, what is the most likely nature of this uroliths: Struvite? Calcium oxalate? Or urate?
- `endo-1061` (type_fr_differe) — What critical form of monitoring is required during calcium gluconate infusion in a dog with hypocalcemia to ensure safety during treatment and why: Respiratory rate? ECG? Blood pressure?
- `emergency-1341` (nb_options_fr_differe, nb_options_es_differe) — What is the temperature threshold under which an animal is more likely to be at risk of hypothermia: Less than 37.5°C? Less than 37.2°C? Less than 36.9°C
- `emergency-1356` (type_fr_differe) — How often should vasopressors be given during a cardiopulmonary resuscitation: At every cycle of CPR? Every other cycle of CPR? It should not be given?

## QCM dont la bonne réponse est à vérifier en priorité

La banque n’a pas de colonne « bonne réponse » : le moteur la déduit en comparant la réponse rédigée aux options. Ici, le texte de la réponse ne contient pas exactement une seule option, donc la déduction est la plus fragile.

- `cardio-0001` — At what approximate diameter of left atrial dilation is a cat considered at risk for thrombus formation?
  - Options : A. ~5mm · B. ~10mm · **C. ~15mm ✓**
  - Réponse de la carte : Cats are at increased risk of thrombus formation when the left atrial diameter exceeds approximately 15–16 mm.
- `cardio-0022` — Above which right atrial pressure threshold level is ascites likely to occur in congestive heart failure?
  - Options : A. above 5mmHg · B. 10mmHg · **C. 15mmHg ✓**
  - Réponse de la carte : Ascites is likely to occur when the right atrial pressure (or central venous pressure) rises above 15 mmHg. Normally, right atrial pressure is below 5 mmHg. When it exceeds this level significantly—especially beyond 15 mmHg—it leads to increased hydrostatic pressure in the venous system, promoting fluid leakage into the abdominal cavity and resulting in ascites.
- `neuro-0242` — Head tilt is most commonly seen with?
  - Options : **A. Vestibular disease ✓** · B. Forebrain disease · C. brainstem disease
  - Réponse de la carte : Vestibular disease. Head tilt is a classic sign of vestibular dysfunction, often resulting from a loss of balance due to impairment of the peripheral or central vestibular system. While brainstem lesions can involve the vestibular nuclei, head tilt is not a typical feature of forebrain disease.
- `neuro-0259` — What is a classic features of steroid responsive meningitis arteritis?
  - Options : **A. cervical spinal hyperaesthesia ✓** · B. Paralysis of the hind limbs · C. loss of deep pain sensation
  - Réponse de la carte : Cervical spinal hyperesthesia
- `neuro-0335` — In the 3 neuron oculosympathetic pathway, where does the first order neuron synapses with the second order neuron?
  - Options : A. In the brainstem · **B. Between the T1 and T3 spinal cord levels ✓** · C. in Between the C1 and C3 spinal cord levels
  - Réponse de la carte : Between the T1 and T3 spinal cord level.
- `infect-0449` — How much time after botulism toxin ingestion do clinical signs usually occur?
  - Options : **A. 12h ✓** · B. 3 days · C. 7 days
  - Réponse de la carte : 12 hours.
- `infect-0487` — Which antibiotics duo is preferred to treat salmonella infections in clinically ill patients?
  - Options : A. Amoxicillin or clindamycin · **B. Trimethoprim-sulfonamides or enrofloxacin ✓** · C. Ceftriaxone or doxycycline
  - Réponse de la carte : Trimethoprim-sulfonamides & enrofloxacin.
- `git-0627` — Which salivary gland is most commonly attained during sialadentis (inflammation of a salivary gland) in dogs?
  - Options : A. The parotid · **B. The zigomatic ✓** · C. the sublingual
  - Réponse de la carte : The zygomatic salivary gland. The dog may exhibit a painful swelling in the orbital or retrobulbar region, accompanied by exophthalmos.
- `git-0703` — Which molecule do we commonly measure to assess cobalamin concentration status in dogs?
  - Options : **A. Methylmalonic Acid ✓** · B. Folate · C. iron
  - Réponse de la carte : Methylmalonic Acid. It increases when intracellular B12 availability is reduced. Homocysteine can also be measured, it increases when there is intracellular folate or B12 deficiency, but this marker is less reliable than the measurement of MMA concentration.
- `git-0717` — Which breed of cats is predisposed to feline gastrointestinal eosinophilic sclerosing fibroplasia (FGESF)?
  - Options : A. Maine Coons · B. Bengals · **C. Ragdols ✓**
  - Réponse de la carte : Ragdolls appear to be predisposed
- `git-0732` — In dogs which part of the intestinal tract do adenoma and adenocarcinomas have a predilection for?
  - Options : **A. The large intestine ✓** · B. The small intestine · C. the stomach
  - Réponse de la carte : For the large intestine rather than the small intestine. However, gastric carcinomas are also quite common.
- `git-0773` — Which dosage of acetaminophen (paracetamol) can lead to hepatotoxicosis in dogs: dose in excess of?
  - Options : A. 30mg/kg · B. 70mg/kg · **C. 100mg/kg ✓**
  - Réponse de la carte : Doses in excess of 100 mg/kg can lead to hepatotoxicosis and dose in excess of more than 200 mg/kg can lead to methemoglobinemia in dogs. There is no safe dosage for cats.
- `nephro-0881` — Medical management in treating ureteral obstructions is effective in?
  - Options : **A. ~10% of cases ✓** · B. ~25% of cases · C. 50% of cases
  - Réponse de la carte : 10%. Medical management is effective in fewer than 13% of cases, which is why interventional procedures are usually required to relieve obstructions and prevent further kidney injury.
- `nephro-0882` — Which type of azotaemia does an elevated BUN/creatinine ratio indicate?
  - Options : **A. Pre-renal ✓** · B. Renal · C. post-renal
  - Réponse de la carte : Pre-renal azotaemia. Indeed, BUN usually increases in the blood at a greater rate than creatinine. In the case of pre-renal azotaemia, not only both BUN and creatinine excretion is greatly reduced, increasing the BUN/creatinine ratio.
- `nephro-0883` — Which toxic agents can lead to the following scenario : A cat has marked azotemia but shows minimal signs and maintains an appetite?
  - Options : A. Ethylene glycol · **B. Lilys ✓** · C. grapes
  - Réponse de la carte : Lily intoxication.
- `nephro-0949` — How long should immunosuppressive therapy be continued before evaluating its efficacy in dogs with glomerular disease?
  - Options : A. For 1-2 weeks · B. For 4-6 weeks · **C. for 8-12 weeks ✓**
  - Réponse de la carte : If no issues arise, therapy should be continued for at least 8-12 weeks before thinking about treatment change.
- `nephro-0998` — What is the most common cause of chronic lower urinary tract signs in cats?
  - Options : A. Urinary tract infections · B. Bladder stones · **C. feline idiopathic cystitis ✓**
  - Réponse de la carte : Feline idiopathic/interstitial cystitis.
- `endo-1061` — What critical form of monitoring is required during calcium gluconate infusion in a dog with hypocalcemia to ensure safety during treatment and why?
  - Options : A. Respiratory rate · **B. ECG ✓** · C. Blood pressure
  - Réponse de la carte : Electrocardiogram monitoring. If bradycardia, premature ventricular complexes or shortening of the Q-T intervals develops, the infusion of calcium gluconate should be stopped.
- `endo-1186` — Which proportion of incidental adrenal gland mass are malignant?
  - Options : A. 2-10% · **B. 14-30% ✓** · C. 53-70%
  - Réponse de la carte : 15-30%.
- `endo-1217` — Which dog breed most rarely have diabetes?
  - Options : **A. Boxer ✓** · B. Samoyed · C. Cairn terrier
  - Réponse de la carte : Boxers. Boxers are not typically recognised as a breed with a high predisposition to diabetes while Cairn terrier and samoyed are.
- `emergency-1269` — What is the priority treatment plan for an animal with cardiogenic shock which would greatly change its state?
  - Options : **A. Increase contractility of the heart ✓** · B. Increase the pre-load to increase cardiac output · C. improve the partial pressure of O2 in the arterial blood
  - Réponse de la carte : Increasing contractility of the heart and also correct arrhythmias. Increasing pre-load might worsen the cardiac pathology, especially if there is already a cardiac insufficiency causing pulmonary oedema. Improving the partial pressure of O2 in the arterial blood would be useful but more suitable for a metabolic shock. Here we specify cardiogenic shock.
- `emergency-1341` — What is the temperature threshold under which an animal is more likely to be at risk of hypothermia … Less than 36.9°C?
  - Options : A. Less than 37.5°C · **B. Less than 37.2°C ✓**
  - Réponse de la carte : Less than 37.2d C or 99d F.
- `emergency-1359` — What dosage of IV isotonic crystalloid bolus should be administered to dogs with confirmed or suspected hypovolaemia?
  - Options : A. 5-10mL/kg · B. 10-20mL/kg · **C. 20-30mL/kg ✓**
  - Réponse de la carte : 20-30 mL/kg.
- `emergency-1382` — What is the preferred antidotal drug to treat ethylene glycol intoxication?
  - Options : A. Ethanol · **B. Fomepizole ✓**
  - Réponse de la carte : Fomepizole. This drug inhibits the enzyme responsible for the production of toxic metabolites resulting from the metabolism of ethylene glycol. It also does not have the same well-known side effect of ethanol ingestion.
- `emergency-1386` — Which disease has been associated with the ingestion of grapes or raisins in dogs?
  - Options : A. Hepatic encephalopathy · B. Pancreatitis · **C. Acute kidney disease ✓**
  - Réponse de la carte : Acute kidney injury.
- `emergency-1423` — Which agents has poor analgesia and good sedation actions?
  - Options : **A. Buprenorphine ✓** · B. Butorphanol
  - Réponse de la carte : Butorphanol. It is a Kappa agonist while buprenorphine is a partial Mu agonist which induce good analgesia and poor sedation.

## Cartes avec plusieurs « ? » jouées comme des questions ouvertes

- `infect-0417` — What is the core vaccine for cats? WSAVA guidelines?
- `infect-0473` — What is the common haematological disorder found with anaplasma infection (both A. phagocytophylum and A. platys)? what does each strand infect in the body?
- `git-0815` — How many teeth can we usually find in a normal dog: 40? 42? 44?
- `nephro-0824` — Which biochemical marker is thought to allow for earlier detection of renal disease: Creatinine? SMDA? urea?
- `nephro-0871` — In which part of the kidney do leptospira most commonly replicate? in the renal tubules? In the renal medulla? Or in the loop of henle?
- `nephro-0915` — When should serum phosphate concentrations be reassessed after starting a new diet? 1-2 weeks later? 4-6 weeks later? or 8-10 weeks later?
- `nephro-0932` — When should mildly stable hypertensive cats and dogs be rechecked respectively after initiating anti-hypertensive therapy: 2 days later? 7-10 days later? Or 1 month later?
- `nephro-0979` — What other pathological finding is needed along bacteriuria to make a definitive diagnosis of urinary tract infection? why?
- `endo-1047` — ~~Which tube should be used for PTH assessment: Citrate tube? EDTA tube? Or serum tubes?~~
- `endo-1053` — After total thyroid and parathyroidectomy, which hormone deficiency will have the biggest impact: calcitonin deficiency? Or PTH deficiency?
- `endo-1221` — Is it recommended to give dexamethasone to a dog suspected of hypoadrenocorticocism? and why?
- `emergency-1241` — What would be the packed cell volume (normal - low - high?) and total protein (normal - low - high?) of an animal with hypovolaemia secondary to haemorrhage?
- `emergency-1356` — How often should vasopressors be given during a cardiopulmonary resuscitation: At every cycle of CPR? Every other cycle of CPR? It should not be given?

## « True or false » sans verdict

- `git-0622` — True or false? X ray is the imaging method of choice for detecting an oral foreign body’s location.
  - Réponse : Ultrasound, computed tomography, and magnetic resonance imaging are generally more effective than radiographs for accurately locating hidden foreign bodies. a thorough oral examination with probing under heavy sedation/GA might even be more efficient than imaging modalities.
- `nephro-0875` — True or false? Unilateral ureteral obstruction will cause signs of post-renal azotaemia even if the other kidney is perfectly healthy.
  - Réponse : Unilateral obstruction do not usually cause any biochemical findings or clinical signs because the other healthy kidney compensate for it. However, post-renal azotaemia will happen if there is a bilateral ureteral or a urethral obstruction.

## Doublons

- `cardio-0186` — This is a 25mm/s and 10mm/mV ECG, What type of rhythm anomaly does it show? (doublon_de_cardio-0185)

## Réponses absentes ou très courtes, questions très courtes

- `cardio-0072` — What is a PDA?
  - Réponse : A PDA, or patent ductus arteriosus, is a congenital heart defect in which the ductus arteriosus, a foetal blood vessel connecting the pulmonary artery to the descending aorta, fails to close after birth. This results in abnormal blood flow from the aorta into the pulmonary circulation, leading to volume overload of the left heart and potentially progressing to congestive heart failure if left untreated.
- `neuro-0302` — How many elimination half life does it take for an anti-seizure drug to reach a steady state concentration. 3? 5? 10?
  - Réponse : 5.

## Cartes barrées dans Notion

L’énoncé est encadré de `~~` : la carte a été barrée dans Notion, mais l’extraction l’a gardée, le jeu la distribue et affiche les `~~` tels quels. À trancher pour chacune : retirer la carte, ou la garder sans le barré.

- `git-0616` — ~~How does stomatitis manifest in adult cats? ~~
- `git-0655` — ~~A dog had a oesophageal foreign body removed and was found to have oesophageal necrosis or ulceration, how much time should it be fasted for?~~
- `git-0713` — ~~What is the main thing which should be done to manage immuno-suppressive responsive enteropathies in cats?~~
- `git-0719` — ~~There is no evidence of an immune-mediated pathogenesis for lymphangiectasia in dogs, however it is still recommended to give prednisolone as a part of the treatment, why is that?~~
- `git-0729` — ~~A 4 years old giant Schnauzer comes in emergency because of odd seemingly painful vocalisation. The owner reports the dog has been trying to vomit for the last hour but unsuccessfully. What is this dog most likely suffering from and what is the next best diagnostic step?~~
- `git-0777` — ~~Why can chronic hepatitis be a diagnostic challenge? ~~
- `nephro-0837` — ~~The presence of neutrophilic white blood cell would be representative of which underlying pathology?~~
- `nephro-0846` — ~~Why may renal cortex thickness be a better indicator of chronic kidney disease than total renal dimensions.~~
- `nephro-0907` — ~~What initial consideration is crucial when creating a chronic kidney disease treatment plan for a pet: ~~
- `endo-1047` — ~~Which tube should be used for PTH assessment: Citrate tube? EDTA tube? Or serum tubes?~~
- `endo-1097` — ~~Why can’t anti-thyroid drugs be mixed with a low-iodine diet in hyperthyroid cats?~~
- `endo-1101` — ~~What are the values characteristics of hypoglycaemia (in mg/dL or in mmol/L)? -~~
- `endo-1112` — ~~Above which pH threshold is a dog considered to be in acidosis?~~
- `endo-1131` — ~~Fructosamine are synthesized from the binding of which molecules? ~~
- `endo-1181` — ~~What are the most common metabolic clinical signs of hyperadrenocorticocism in cats?~~
- `endo-1206` — ~~Which hormone do carcinoid tumours secrete?~~
- `emergency-1360` — ~~True or false? Milk can decrease gastric irritation after intoxication by petroleum distillates. ~~

## Autre balisage résiduel

- `endo-1103` — Why must dextrose administration be carefully managed in dogs with insulinomas?

## Traductions périmées

L’anglais a changé depuis la traduction (le plus souvent via une correction). Le jeu sert alors la carte en anglais, même en français ou en espagnol.

FR : aucune

ES : aucune

## Corrections appliquées

- `cardio-0022` — accept (2026-08-17)
- `cardio-0058` — question, answer, difficulty (2026-08-13)
- `cardio-0089` — question (2026-08-16)
- `cardio-0147` — difficulty (2026-08-15)
- `cardio-0158` — question (2026-08-16)
- `cardio-0176` — answer (2026-08-15)
- `neuro-0244` — question (2026-08-13)
- `neuro-0260` — difficulty (2026-08-13)
- `neuro-0301` — question (2026-08-15)
- `neuro-0322` — question, answer (2026-08-15)
- `neuro-0351` — difficulty (2026-08-15)
- `infect-0431` — question (2026-08-16)
- `infect-0469` — question (2026-08-16)
- `infect-0499` — question (2026-08-16)
- `infect-0500` — question (2026-08-16)
- `infect-0570` — answer (2026-08-13)
- `git-0618` — answer, difficulty (2026-08-13)
- `git-0652` — answer (2026-08-13)
- `git-0674` — question (2026-08-13)
- `git-0762` — answer (2026-08-13)
- `nephro-0836` — question (2026-08-16)
- `nephro-0904` — question (2026-08-15)
- `nephro-0908` — question, answer (2026-08-15)
- `nephro-0919` — answer (2026-08-13)
- `nephro-0931` — answer (2026-08-13)
- `nephro-0940` — question (2026-08-16)
- `nephro-0969` — answer (2026-08-13)
- `nephro-0972` — answer (2026-08-15)
- `endo-1028` — question (2026-08-15)
- `endo-1105` — question (2026-08-17)
- `endo-1133` — question, accept (2026-08-17)
- `endo-1148` — question (2026-08-13)
- `endo-1156` — question, difficulty (2026-08-15)
- `endo-1163` — question (2026-08-16)
- `endo-1204` — question, answer (2026-08-13)
- `endo-1212` — difficulty (2026-08-13)
- `emergency-1242` — question, answer (2026-08-15)
- `emergency-1269` — accept (2026-08-17)
- `emergency-1281` — answer (2026-08-15)
- `emergency-1295` — question (2026-08-14)
- `emergency-1348` — question, answer (2026-08-15)
- `emergency-1382` — accept (2026-08-17)
- `emergency-1405` — question (2026-08-16)
- `emergency-1412` — question (2026-08-15)

## Corrections ignorées

_Aucune._
