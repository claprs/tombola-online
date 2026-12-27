// I nomi dei numeri nella Smorfia napoletana (versione per tutta la famiglia).
export const SMORFIA = ['',
  "l'Italia", 'la bambina', 'la gatta', 'il maiale', 'la mano', 'quella che guarda a terra', 'il vaso', 'la Madonna', 'la figliolanza', 'i fagioli',
  'i topolini', 'il soldato', "Sant'Antonio", "l'ubriaco", 'il ragazzo', 'il sedere', 'la disgrazia', 'il sangue', 'la risata', 'la festa',
  'la donna nuda', 'il matto', 'lo scemo', 'le guardie', 'Natale', 'Nannina', 'il pitale', 'il seno', 'il padre dei bambini', 'le palle del tenente',
  'il padrone di casa', 'il capitone', 'gli anni di Cristo', 'la testa', "l'uccellino", 'le nacchere', 'il monaco', 'le botte', 'il cappio', "l'ernia",
  'il coltello', 'il caffè', 'la donna al balcone', 'la prigione', 'il vino buono', 'i soldi', 'il morto', 'il morto che parla', 'il pezzo di carne', 'il pane',
  'il giardino', 'la mamma', 'il vecchio', 'il cappello', 'la musica', 'la caduta', 'il gobbo', 'il pacco', 'i peli', 'il lamento',
  'il cacciatore', 'il morto ammazzato', 'la sposa', 'la marsina', 'il pianto', 'le due zitelle', 'il totano nella chitarra', 'la zuppa cotta', 'sottosopra', 'il palazzo',
  "l'uomo da niente", 'lo stupore', "l'ospedale", 'la grotta', 'Pulcinella', 'la fontana', 'le gambe delle donne', 'la bella ragazza', 'il ladro', 'la bocca',
  'i fiori', 'la tavola imbandita', 'il maltempo', 'la chiesa', 'le anime del Purgatorio', 'la bottega', 'i pidocchi', 'i caciocavalli', 'la vecchia', 'la paura'];

// "il 45", ma "l'8", "l'11", "l'80"
export const conArticolo = n => (n === 1 || n === 8 || n === 11 || (n >= 80 && n <= 89) ? "l'" : 'il ') + n;
export const euro = c => (c < 0 ? '-' : '') + Math.floor(Math.abs(c) / 100) + ',' + String(Math.abs(c) % 100).padStart(2, '0') + ' €';
