# Inventário anatômico do atlas (gerado)

Fonte: `public/models/head.glb` (Z-Anatomy / BodyParts3D, CC BY-SA 4.0). Gerado por `npm run inventory` em 2026-12-11.

- Nós anatômicos com ID estável: **327** (lados esquerdo/direito separados)
- Estruturas distintas (`structureId`): **174**
- Marcadores de origem/inserção muscular: **83**

## Categorias do curso × disponibilidade

| Categoria | Situação | Estruturas | Observação |
|---|---|---|---|
| Pele | Disponível | 21 (`skin.frontal_region`, `skin.parietal_region`, `skin.occipital_region`, `skin.temporal_region`, `skin.mastoid_region`, `skin.orbital_region`, …) | 21 regiões cutâneas (Z-Anatomy), subdivididas. |
| Tecido subcutâneo | Ausente | — | Sem malha no Z-Anatomy. |
| Compartimentos adiposos | Ausente | — | Sem malhas de compartimentos de gordura superficial/profunda. |
| SMAS | Ausente | — | Não há malha do SMAS. Não simular: exige modelo validado e revisão do professor. |
| Platisma | Disponível | 1 (`muscle.platysma`) | muscle.platysma (E/D). |
| Músculos faciais | Disponível | 43 (`muscle.frontalis`, `muscle.occipitalis`, `muscle.temporoparietalis`, `muscle.epicranial_aponeurosis`, `muscle.procerus`, `muscle.corrugator_supercilii`, …) | Mímica, mastigação, extraoculares e supra-hióideos. |
| Fáscia temporal | Ausente | — | Somente a aponeurose epicraniana (muscle.epicranial_aponeurosis) existe. |
| Fáscia parotídeo-massetérica | Ausente | — | Há a região cutânea parotideomassetérica (skin.parotideomasseteric_region), não a fáscia. |
| Nervo facial | Aproximada | 1 (`nerve.facial_nerve`) | Tronco e raiz; ramos obtidos por segmentação geométrica da malha original. |
| Ramos temporais | Aproximada | 1 (`nerve.facial_temporal_branches`) | Segmentação geométrica aproximada. |
| Ramos zigomáticos | Aproximada | 1 (`nerve.facial_zygomatic_branches`) | Segmentação geométrica aproximada. |
| Ramos bucais | Aproximada | 1 (`nerve.facial_buccal_branches`) | Segmentação geométrica aproximada. |
| Ramo marginal mandibular | Aproximada | 1 (`nerve.facial_marginal_mandibular_branch`) | Segmentação geométrica aproximada. |
| Ramos cervicais | Aproximada | 1 (`nerve.facial_cervical_branch`) | Segmentação geométrica aproximada. |
| Artérias | Disponível | 27 (`vessel.external_carotid_artery`, `vessel.internal_carotid_artery`, `vessel.facial_artery`, `vessel.angular_artery`, `vessel.superior_labial_artery`, `vessel.inferior_labial_artery`, …) |  |
| Veias | Disponível | 20 (`vessel.facial_vein`, `vessel.angular_vein`, `vessel.superior_labial_vein`, `vessel.inferior_labial_veins`, `vessel.submental_vein`, `vessel.common_facial_vein`, …) | Inclui seios venosos durais. |
| Ligamentos de retenção | Ausente | — | Ligamentos zigomático, mandibular, massetérico etc. ausentes. |
| Espaços anatômicos | Ausente | — | Espaços pré-massetérico, pré-zigomático etc. ausentes. |
| Planos de dissecção | Ausente | — | Representação esquemática futura deve ser identificada como tal. |
| Zonas de risco | Ausente | — | Representação esquemática pendente de definição e revisão do professor. |

**Regras:** nenhuma geometria nova é apresentada como cientificamente validada. Estruturas ausentes são informadas ao professor nos presets (campo `missing`). Novas estruturas exigem revisão médica do professor. A segmentação dos ramos do nervo facial permanece identificada como aproximação.

## Estruturas por camada

### bones (22)

| structureId | Nome | Lados |
|---|---|---|
| `bone.frontal_bone` | Frontal bone | midline |
| `bone.parietal_bone` | Parietal bone | left, right |
| `bone.occipital_bone` | Occipital bone | midline |
| `bone.temporal_bone` | Temporal bone | left, right |
| `bone.sphenoid_bone` | Sphenoid bone | midline |
| `bone.ethmoid_bone` | Ethmoid bone | midline |
| `bone.maxilla` | Maxilla | left, right |
| `bone.zygomatic_bone` | Zygomatic bone | left, right |
| `bone.nasal_bone` | Nasal bone | left, right |
| `bone.lacrimal_bone` | Lacrimal bone | left, right |
| `bone.palatine_bone` | Palatine bone | left, right |
| `bone.inferior_nasal_concha` | Inferior nasal concha | left, right |
| `bone.vomer` | Vomer | midline |
| `bone.mandible` | Mandible | midline |
| `bone.hyoid_bone` | Hyoid bone | midline |
| `bone.atlas_c1` | Atlas (C1) | midline |
| `bone.axis_c2` | Axis (C2) | midline |
| `bone.major_alar_cartilage` | Major alar cartilage | left, right |
| `bone.lateral_nasal_cartilage` | Lateral process of septal cartilage | left, right |
| `bone.septal_cartilage` | Septal nasal cartilage | midline |
| `bone.maxillary_teeth` | Upper (maxillary) teeth | midline |
| `bone.mandibular_teeth` | Lower (mandibular) teeth | midline |

### eyes (12)

| structureId | Nome | Lados |
|---|---|---|
| `organ.frontal_sinus` | Frontal sinus | midline |
| `organ.sphenoidal_sinus` | Sphenoidal sinus | midline |
| `organ.ethmoidal_cells` | Ethmoidal cells | left, right |
| `organ.eyeball` | Eyeball | left, right |
| `organ.lacrimal_gland` | Lacrimal gland | left, right |
| `organ.lacrimal_sac` | Lacrimal sac | left, right |
| `organ.nasolacrimal_duct` | Nasolacrimal duct | left, right |
| `organ.parotid_gland` | Parotid gland | left, right |
| `organ.parotid_duct` | Parotid duct | left, right |
| `organ.submandibular_gland` | Submandibular gland | left, right |
| `organ.tongue` | Tongue | midline |
| `organ.sublingual_gland` | Sublingual gland | left, right |

### muscles (43)

| structureId | Nome | Lados |
|---|---|---|
| `muscle.frontalis` | Frontalis (frontal belly of occipitofrontalis) | left, right |
| `muscle.occipitalis` | Occipitalis (occipital belly of occipitofrontalis) | left, right |
| `muscle.temporoparietalis` | Temporoparietalis | left, right |
| `muscle.epicranial_aponeurosis` | Epicranial aponeurosis | left, right |
| `muscle.procerus` | Procerus | left, right |
| `muscle.corrugator_supercilii` | Corrugator supercilii | left, right |
| `muscle.orbicularis_oculi_orbital` | Orbicularis oculi – orbital part | left, right |
| `muscle.orbicularis_oculi_palpebral` | Orbicularis oculi – palpebral part | left, right |
| `muscle.nasalis` | Nasalis | left, right |
| `muscle.depressor_septi_nasi` | Depressor septi nasi | left, right |
| `muscle.levator_labii_superioris_alaeque_nasi` | Levator labii superioris alaeque nasi | left, right |
| `muscle.levator_labii_superioris` | Levator labii superioris | left, right |
| `muscle.levator_anguli_oris` | Levator anguli oris | left, right |
| `muscle.zygomaticus_major` | Zygomaticus major | left, right |
| `muscle.zygomaticus_minor` | Zygomaticus minor | left, right |
| `muscle.risorius` | Risorius | left, right |
| `muscle.buccinator` | Buccinator | left, right |
| `muscle.orbicularis_oris` | Orbicularis oris | left, right |
| `muscle.depressor_anguli_oris` | Depressor anguli oris | left, right |
| `muscle.depressor_labii_inferioris` | Depressor labii inferioris | left, right |
| `muscle.mentalis` | Mentalis | left, right |
| `muscle.platysma` | Platysma | left, right |
| `muscle.temporalis` | Temporalis | left, right |
| `muscle.masseter_superficial` | Masseter – superficial part | left, right |
| `muscle.masseter_deep` | Masseter – deep part | left, right |
| `muscle.medial_pterygoid` | Medial pterygoid | left, right |
| `muscle.lateral_pterygoid_superior` | Lateral pterygoid – superior head | left, right |
| `muscle.lateral_pterygoid_inferior` | Lateral pterygoid – inferior head | left, right |
| `muscle.sternocleidomastoid` | Sternocleidomastoid | left, right |
| `muscle.digastric_anterior` | Digastric – anterior belly | left, right |
| `muscle.digastric_posterior` | Digastric – posterior belly | left, right |
| `muscle.mylohyoid` | Mylohyoid | left, right |
| `muscle.stylohyoid` | Stylohyoid | left, right |
| `muscle.levator_palpebrae_superioris` | Levator palpebrae superioris | left, right |
| `muscle.superior_rectus` | Superior rectus | left, right |
| `muscle.inferior_rectus` | Inferior rectus | left, right |
| `muscle.medial_rectus` | Medial rectus | left, right |
| `muscle.lateral_rectus` | Lateral rectus | left, right |
| `muscle.superior_oblique` | Superior oblique | left, right |
| `muscle.inferior_oblique` | Inferior oblique | left, right |
| `muscle.geniohyoid` | Geniohyoid | left, right |
| `muscle.genioglossus` | Genioglossus | left, right |
| `muscle.hyoglossus` | Hyoglossus | left, right |

### nerves (24)

| structureId | Nome | Lados |
|---|---|---|
| `nerve.facial_buccal_branches` | Buccal branches of facial nerve | left, right |
| `nerve.facial_cervical_branch` | Cervical branch of facial nerve | left, right |
| `nerve.facial_marginal_mandibular_branch` | Marginal mandibular branch of facial nerve | left, right |
| `nerve.facial_temporal_branches` | Temporal branches of facial nerve | left, right |
| `nerve.facial_nerve` | Facial nerve (CN VII) – root & trunk | left, right |
| `nerve.facial_zygomatic_branches` | Zygomatic branches of facial nerve | left, right |
| `nerve.chorda_tympani` | Chorda tympani | left, right |
| `nerve.trigeminal_nerve` | Trigeminal nerve (CN V) | left, right |
| `nerve.trigeminal_sensory_root` | Sensory root of trigeminal nerve | left, right |
| `nerve.trigeminal_motor_root` | Motor root of trigeminal nerve | left, right |
| `nerve.ophthalmic_nerve` | Ophthalmic nerve (V1) | left, right |
| `nerve.maxillary_nerve` | Maxillary nerve (V2) | left, right |
| `nerve.mandibular_nerve_anterior` | Mandibular nerve (V3) – anterior division | left, right |
| `nerve.mandibular_nerve_posterior` | Mandibular nerve (V3) – posterior division | left, right |
| `nerve.buccal_nerve` | Buccal nerve | left, right |
| `nerve.lingual_nerve` | Lingual nerve | left, right |
| `nerve.inferior_alveolar_nerve` | Inferior alveolar nerve | left, right |
| `nerve.mental_nerve` | Mental nerve | left, right |
| `nerve.nerve_to_mylohyoid` | Nerve to mylohyoid | left, right |
| `nerve.optic_nerve` | Optic nerve (CN II) | left, right |
| `nerve.oculomotor_nerve` | Oculomotor nerve (CN III) | left, right |
| `nerve.trochlear_nerve` | Trochlear nerve (CN IV) | left, right |
| `nerve.abducens_nerve` | Abducens nerve (CN VI) | left, right |
| `nerve.hypoglossal_nerve` | Hypoglossal nerve (CN XII) | left, right |

### brain (5)

| structureId | Nome | Lados |
|---|---|---|
| `brain.cerebral_hemisphere` | Cerebral hemisphere | left, right |
| `brain.cerebellum` | Cerebellum | midline |
| `brain.brainstem` | Brainstem | midline |
| `brain.corpus_callosum` | Corpus callosum | midline |
| `brain.falx_cerebri` | Falx cerebri | midline |

### vessels (47)

| structureId | Nome | Lados |
|---|---|---|
| `vessel.external_carotid_artery` | External carotid artery | left, right |
| `vessel.internal_carotid_artery` | Internal carotid artery | left, right |
| `vessel.facial_artery` | Facial artery | left, right |
| `vessel.angular_artery` | Angular artery | left, right |
| `vessel.superior_labial_artery` | Superior labial artery | left, right |
| `vessel.inferior_labial_artery` | Inferior labial artery | left, right |
| `vessel.submental_artery` | Submental artery | left, right |
| `vessel.superficial_temporal_artery` | Superficial temporal artery | left, right |
| `vessel.superficial_temporal_artery_frontal_branch` | Frontal branch of superficial temporal artery | left, right |
| `vessel.transverse_facial_artery` | Transverse facial artery | left, right |
| `vessel.maxillary_artery` | Maxillary artery | left, right |
| `vessel.inferior_alveolar_artery` | Inferior alveolar artery | left, right |
| `vessel.infraorbital_artery` | Infra-orbital artery | left, right |
| `vessel.occipital_artery` | Occipital artery | left, right |
| `vessel.ophthalmic_artery` | Ophthalmic artery | left, right |
| `vessel.supraorbital_artery` | Supra-orbital artery | left, right |
| `vessel.supratrochlear_artery` | Supratrochlear artery | left, right |
| `vessel.facial_vein` | Facial vein | left, right |
| `vessel.angular_vein` | Angular vein | left, right |
| `vessel.superior_labial_vein` | Superior labial vein | left, right |
| `vessel.inferior_labial_veins` | Inferior labial veins | left, right |
| `vessel.submental_vein` | Submental vein | left, right |
| `vessel.common_facial_vein` | Common facial vein | left, right |
| `vessel.retromandibular_vein` | Retromandibular vein | left, right |
| `vessel.superficial_temporal_veins` | Superficial temporal veins | left, right |
| `vessel.internal_jugular_vein` | Internal jugular vein | left, right |
| `vessel.external_jugular_vein` | External jugular vein | left, right |
| `vessel.posterior_auricular_vein` | Posterior auricular vein | left, right |
| `vessel.middle_meningeal_artery` | Middle meningeal artery | left, right |
| `vessel.buccal_artery` | Buccal artery | left, right |
| `vessel.anterior_deep_temporal_artery` | Anterior deep temporal artery | left, right |
| `vessel.posterior_deep_temporal_artery` | Posterior deep temporal artery | left, right |
| `vessel.descending_palatine_artery` | Descending palatine artery | left, right |
| `vessel.posterior_superior_alveolar_artery` | Posterior superior alveolar artery | left, right |
| `vessel.mental_artery` | Mental branch of inferior alveolar artery | left, right |
| `vessel.lacrimal_artery` | Lacrimal artery | left, right |
| `vessel.ascending_pharyngeal_artery` | Ascending pharyngeal artery | left, right |
| `vessel.vertebral_artery` | Vertebral artery | left, right |
| `vessel.lingual_vein` | Lingual vein | left, right |
| `vessel.maxillary_veins` | Maxillary veins | left, right |
| `vessel.superior_ophthalmic_vein` | Superior ophthalmic vein | left, right |
| `vessel.inferior_ophthalmic_vein` | Inferior ophthalmic vein | left, right |
| `vessel.transverse_sinus` | Transverse sinus | left, right |
| `vessel.sigmoid_sinus` | Sigmoid sinus | left, right |
| `vessel.cavernous_sinus` | Cavernous sinus | left, right |
| `vessel.superior_sagittal_sinus` | Superior sagittal sinus | midline |
| `vessel.straight_sinus` | Straight sinus | midline |

### skin (21)

| structureId | Nome | Lados |
|---|---|---|
| `skin.frontal_region` | Frontal region | left, right |
| `skin.parietal_region` | Parietal region | left, right |
| `skin.occipital_region` | Occipital region | left, right |
| `skin.temporal_region` | Temporal region | left, right |
| `skin.mastoid_region` | Mastoid region | left, right |
| `skin.orbital_region` | Orbital region | left, right |
| `skin.infraorbital_region` | Infra-orbital region | left, right |
| `skin.nasal_region` | Nasal region | left, right |
| `skin.zygomatic_region` | Zygomatic region | left, right |
| `skin.buccal_region` | Buccal region | left, right |
| `skin.parotideomasseteric_region` | Parotid-masseteric region | left, right |
| `skin.oral_region` | Oral region | left, right |
| `skin.mental_region` | Mental region | left, right |
| `skin.auricle` | Auricle (external ear) | left, right |
| `skin.submandibular_triangle` | Submandibular triangle | left, right |
| `skin.submental_triangle` | Submental triangle | left, right |
| `skin.carotid_triangle` | Carotid triangle | left, right |
| `skin.muscular_triangle` | Muscular triangle | left, right |
| `skin.sternocleidomastoid_region` | Sternocleidomastoid region | left, right |
| `skin.lateral_region_of_neck` | Lateral region of neck | left, right |
| `skin.posterior_region_of_neck` | Posterior region of neck | left, right |
