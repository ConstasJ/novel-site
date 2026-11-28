export const CANONICAL_PROJECTS = [
  'Project-SEKAITREE',
  '西大井宇宙',
  '永田町物语',
  '学园都市计划',
  'Project-NOVA',
  '衍生与平行分支',
] as const;

export function getProjectBadgeClass(project: string): string {
  switch (project) {
    case 'Project-SEKAITREE':
      return 'badge-sekaitree';
    case '西大井宇宙':
      return 'badge-nishiooi';
    case '永田町物语':
      return 'badge-nagatacho';
    case '学园都市计划':
      return 'badge-gakuen';
    case 'Project-NOVA':
      return 'badge-nova';
    case '衍生与平行分支':
      return 'badge-parallel';
    default:
      return 'badge-parallel';
  }
}

export interface UniverseCardMeta {
  name: string;
  code: string;
  tagline: string;
  articleUrl: string;
  filterUrl: string;
  badgeClass: string;
}

export const UNIVERSE_COORDINATE_CARDS: UniverseCardMeta[] = [
  {
    name: 'Project-SEKAITREE',
    code: 'PST · 母企划',
    tagline: '统筹总宇宙底座、跨界交通通信金融与跨作品正统联动。',
    articleUrl: '/wiki/projects/Project-SEKAITREE/',
    filterUrl: '/wiki/?project=Project-SEKAITREE',
    badgeClass: 'badge-sekaitree',
  },
  {
    name: '西大井宇宙',
    code: 'EH-0001 / EH-01',
    tagline: '《渡边君的青空》《今天的三原同学似乎有点可爱》与西大井校园群像。',
    articleUrl: '/wiki/projects/西大井宇宙/',
    filterUrl: '/wiki/?project=%E8%A5%BF%E5%A4%A7%E4%BA%95%E5%AE%87%E5%AE%99',
    badgeClass: 'badge-nishiooi',
  },
  {
    name: '永田町物语',
    code: 'EH-0055 / EH-55',
    tagline: '经由间章 A 衔接西大井宇宙的现代日本政经改革世界线。',
    articleUrl: '/wiki/projects/永田町物语/',
    filterUrl: '/wiki/?project=%E6%B0%B8%E7%94%B0%E7%94%BA%E7%89%A9%E8%AF%AD',
    badgeClass: 'badge-nagatacho',
  },
  {
    name: '学园都市计划',
    code: 'HY-0001 / HY-01',
    tagline: '经由间章 B 衔接的多法则复合世界，涵盖冈城联邦、赤色联盟与基沃托斯。',
    articleUrl: '/wiki/projects/学园都市计划/',
    filterUrl: '/wiki/?project=%E5%AD%A6%E5%9B%AD%E9%83%BD%E5%B8%82%E8%AE%A1%E5%88%92',
    badgeClass: 'badge-gakuen',
  },
];
