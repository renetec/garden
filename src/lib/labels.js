// Static label translations + category icons

export const TYPES = {
  arbre:      { fr: 'Arbre',      en: 'Tree',     icon: '🌳' },
  arbuste:    { fr: 'Arbuste',    en: 'Shrub',    icon: '🌿' },
  plante:     { fr: 'Plante',     en: 'Plant',    icon: '🌱' },
  champignon: { fr: 'Champignon', en: 'Mushroom', icon: '🍄' },
  fougere:    { fr: 'Fougère',    en: 'Fern',     icon: '🌿' },
  mousse:     { fr: 'Mousse',     en: 'Moss',     icon: '🟢' },
};

export const USE_ICONS = {
  comestible: '🍽️',
  médicinal:  '💊',
  parfum:     '🌸',
  teinture:   '🎨',
  artisanat:  '🪵',
  cérémoniel: '🛡️',
  cosmétique: '✨',
  fibres:     '🧵',
  jardin:     '🌻',
  mellifère:  '🐝',
  vannerie:   '🧺',
  autres:     '📌',
};

export const RECIPE_TYPE_ICONS = {
  sirop:      '🍯',
  tisane:     '🍵',
  alcool:     '🍷',
  soupe:      '🥣',
  saute:      '🍳',
  confiture:  '🫙',
  condiment:  '🌿',
  tincture:   '🧪',
  cosmetique: '✨',
  boisson:    '🥤',
  dejeuner:   '🥞',
  pickle:     '🥒',
  autre:      '🍴',
};

export const DIFFICULTY_LABELS = {
  facile:    { fr: 'Facile', en: 'Easy', color: 'bg-emerald-100 text-emerald-800' },
  moyen:     { fr: 'Moyen', en: 'Medium', color: 'bg-yellow-100 text-yellow-800' },
  difficile: { fr: 'Difficile', en: 'Hard', color: 'bg-orange-100 text-orange-800' },
};

export const MONTHS_FR = [
  '', 'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

export const MONTHS_EN = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const TOXICITY_BADGE = {
  aucune:    { fr: 'Aucune', en: 'None',     color: 'bg-emerald-100 text-emerald-800' },
  faible:    { fr: 'Faible', en: 'Mild',     color: 'bg-yellow-100 text-yellow-800' },
  modere:    { fr: 'Modérée', en: 'Moderate', color: 'bg-orange-100 text-orange-800' },
  severe:    { fr: 'Sévère', en: 'Severe',   color: 'bg-red-100 text-red-800' },
  mortelle:  { fr: 'Mortelle', en: 'Deadly',  color: 'bg-red-200 text-red-900 font-bold' },
};

export function toxicityBadge(value) {
  if (!value) return null;
  const key = value.toLowerCase().split(/[\s-]/)[0];
  return TOXICITY_BADGE[key] || { fr: value, en: value, color: 'bg-stone-100 text-stone-700' };
}

export const CONSERVATION_BADGES = {
  'Espèces menacées':    { fr: 'Menacée',    en: 'Threatened',  color: 'bg-red-200 text-red-900',       icon: '🔴' },
  'Espèces vulnérables': { fr: 'Vulnérable', en: 'Vulnerable',  color: 'bg-orange-200 text-orange-900', icon: '🟠' },
  'susceptibles':        { fr: 'Susceptible', en: 'Susceptible', color: 'bg-yellow-100 text-yellow-800', icon: '🟡' },
  'Plantes vasculaires': { fr: 'Surveillée', en: 'Watched',     color: 'bg-yellow-100 text-yellow-800', icon: '🟡' },
};

export function conservationBadge(cdpnq) {
  if (!cdpnq) return null;
  for (const [key, info] of Object.entries(CONSERVATION_BADGES)) {
    if (cdpnq.toLowerCase().includes(key.toLowerCase())) return info;
  }
  return { fr: cdpnq, en: cdpnq, color: 'bg-yellow-100 text-yellow-800', icon: '🟡' };
}
