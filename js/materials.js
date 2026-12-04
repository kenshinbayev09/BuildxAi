// Материалдарды таңдау каталогы: әр нұсқа үшін бағдарлы нарықтық баға (Қазақстан, 2026).
// Бағалар satu.kz және olx.kz хабарландыруларындағы диапазоннан алынған орташа бағдар — нақты жеткізушінің прайсы емес.
export const CATALOG = [
  {
    id: 'wall', title: 'Қабырға', key: 'wall',
    items: [
      { id: 'brick', name: 'Керамикалық кірпіш', note: 'берік, ұзақ қызмет етеді', price: 120, unit: 'дана', set: { wall: 'brick', prices: { brick: 120 } }, color: '#a94e35' },
      { id: 'block', name: 'Газоблок D500', note: 'жылы, жеңіл, тез қаланады', price: 1100, unit: 'дана', set: { wall: 'block', prices: { block: 1100 } }, color: '#e6e4dc' },
      { id: 'cinder', name: 'Шлакоблок', note: 'ең арзан, жергілікті', price: 240, unit: 'дана', set: { wall: 'cinder', prices: { cinder: 240 } }, color: '#8f8c86' },
    ],
  },
  {
    id: 'concrete', title: 'Бетон', key: 'concrete',
    items: [
      { id: 'm250', name: 'Бетон М250', note: 'жеке үйдің іргетасы', price: 29000, unit: 'м³', set: { prices: { concrete: 29000 } }, color: '#b9b6ae' },
      { id: 'm300', name: 'Бетон М300', note: 'әмбебап, қаңқа', price: 32000, unit: 'м³', set: { prices: { concrete: 32000 } }, color: '#a7a49c' },
      { id: 'm400', name: 'Бетон М400', note: 'биік үйлерге, жоғары беріктік', price: 36000, unit: 'м³', set: { prices: { concrete: 36000 } }, color: '#8d8a83' },
    ],
  },
  {
    id: 'roof', title: 'Шатыр жабыны', key: 'roof',
    items: [
      { id: 'metal', name: 'Металл черепица', note: 'танымал, жеңіл', price: 2600, unit: 'м²', set: { prices: { roof: 2600 } }, color: '#2f3a33' },
      { id: 'prof', name: 'Профнастил', note: 'арзан, тез монтаж', price: 2100, unit: 'м²', set: { prices: { roof: 2100 } }, color: '#55606a' },
      { id: 'soft', name: 'Жұмсақ (битум) черепица', note: 'тыныш, әдемі', price: 5500, unit: 'м²', set: { prices: { roof: 5500 } }, color: '#7a3b2a' },
    ],
  },
  {
    id: 'window', title: 'Терезе', key: 'window',
    items: [
      { id: 'pvc2', name: 'ПВХ, 2 камералы', note: 'стандарт', price: 85000, unit: 'дана', set: { prices: { window: 85000 } }, color: '#3f6f8c' },
      { id: 'pvc3', name: 'Энергоүнемдегіш, 3 камералы', note: 'жылуды жақсырақ ұстайды', price: 110000, unit: 'дана', set: { prices: { window: 110000 } }, color: '#2e5d78' },
      { id: 'alu', name: 'Алюминий профиль', note: 'витраж, зәулім үйлерге', price: 140000, unit: 'дана', set: { prices: { window: 140000 } }, color: '#5b7c8f' },
    ],
  },
];
export const MAT_SOURCES = [['satu.kz — металл черепица (≈2 200–3 000 ₸/м²)', 'https://satu.kz/Metallocherepitsa-m2.html'], ['satu.kz — бетон М300 (≈24 000–33 000 ₸/м³)', 'https://satu.kz/Beton-m100.html'], ['satu.kz — газоблок D500, шлакоблок', 'https://satu.kz/Penobeton'], ['olx.kz — шлакоблок', 'https://www.olx.kz/stroitelstvo-remont/q-шлакоблок/']];
