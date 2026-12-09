// 浪浪回家 Stray Home — 全站集中設定檔

export const SITE_CONFIG = {
  brandName: '浪浪回家',
  brandEn: 'Stray Home',
  tagline: '台灣流浪動物公益通報、協尋與公立收容資訊平台',
  youtubeVideos: [
    {
      id: 'aCRzgAWj7nI',
      title: '《十二夜》Twelve Nights 完整公益紀錄片',
      description: '記錄台灣公立收容所過去的十二夜制度，推動社會正視棄養與零撲殺生命教育。',
      url: 'https://www.youtube.com/watch?v=aCRzgAWj7nI',
    },
    {
      id: 'KtkkMvYHrl8',
      title: '《十二夜》官方正式預告',
      description: '「領養，不棄養」— 每一隻進所的毛孩，都在等待一個回家的機會。',
      url: 'https://www.youtube.com/watch?v=KtkkMvYHrl8',
    },
  ],
};

// Google Sheets 資料來源（使用 Google Visualization JSON 公開唯讀介面，不直接以 /edit 作為 JSON API）
export const GOOGLE_SHEETS = {
  foundReports: {
    key: 'foundReports',
    label: '通報發現',
    sheetId: '1zKJpmXdVl8YFt6BjkQ90mnlZ15DAgOM_nRq55QhcoGk',
    editUrl: 'https://docs.google.com/spreadsheets/d/1zKJpmXdVl8YFt6BjkQ90mnlZ15DAgOM_nRq55QhcoGk/edit',
    gvizUrl: 'https://docs.google.com/spreadsheets/d/1zKJpmXdVl8YFt6BjkQ90mnlZ15DAgOM_nRq55QhcoGk/gviz/tq?tqx=out:json',
    csvUrl: 'https://docs.google.com/spreadsheets/d/1zKJpmXdVl8YFt6BjkQ90mnlZ15DAgOM_nRq55QhcoGk/export?format=csv',
  },
  lostReports: {
    key: 'lostReports',
    label: '刊登走失',
    sheetId: '1qEG4NcHBORJl2DIu87a8dPerZVy0l5bXwkJ_K56AGdk',
    editUrl: 'https://docs.google.com/spreadsheets/d/1qEG4NcHBORJl2DIu87a8dPerZVy0l5bXwkJ_K56AGdk/edit',
    gvizUrl: 'https://docs.google.com/spreadsheets/d/1qEG4NcHBORJl2DIu87a8dPerZVy0l5bXwkJ_K56AGdk/gviz/tq?tqx=out:json',
    csvUrl: 'https://docs.google.com/spreadsheets/d/1qEG4NcHBORJl2DIu87a8dPerZVy0l5bXwkJ_K56AGdk/export?format=csv',
  },
  shelters: {
    key: 'shelters',
    label: '全台公立收容所',
    sheetId: '1Hgy_sRuPIFk9hwgmYChrGkO5Np4VqeefqLIc3Egp0vg',
    editUrl: 'https://docs.google.com/spreadsheets/d/1Hgy_sRuPIFk9hwgmYChrGkO5Np4VqeefqLIc3Egp0vg/edit',
    gvizUrl: 'https://docs.google.com/spreadsheets/d/1Hgy_sRuPIFk9hwgmYChrGkO5Np4VqeefqLIc3Egp0vg/gviz/tq?tqx=out:json',
    csvUrl: 'https://docs.google.com/spreadsheets/d/1Hgy_sRuPIFk9hwgmYChrGkO5Np4VqeefqLIc3Egp0vg/export?format=csv',
  },
  governmentAnimals: {
    key: 'governmentAnimals',
    label: '全國收容公告',
    sheetId: '1MEEE8IEvKY4LxBwdAUADl74P5Qqwzb0TCGI7emQef9s',
    editUrl: 'https://docs.google.com/spreadsheets/d/1MEEE8IEvKY4LxBwdAUADl74P5Qqwzb0TCGI7emQef9s/edit',
    gvizUrl: 'https://docs.google.com/spreadsheets/d/1MEEE8IEvKY4LxBwdAUADl74P5Qqwzb0TCGI7emQef9s/gviz/tq?tqx=out:json',
    csvUrl: 'https://docs.google.com/spreadsheets/d/1MEEE8IEvKY4LxBwdAUADl74P5Qqwzb0TCGI7emQef9s/export?format=csv',
  },
};

// Google Forms 自訂表單設定（使用 formResponse 背景提交）
export const GOOGLE_FORMS = {
  found: {
    formId: '1FAIpQLSe0ChQA0z7pr51phUVYo6LUqlstFnXmDTExAHdnh5aI5uoRaw',
    actionUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSe0ChQA0z7pr51phUVYo6LUqlstFnXmDTExAHdnh5aI5uoRaw/formResponse',
    fields: {
      animalType: 'entry.1022546460',
      date: 'entry.693710079',
      city: 'entry.1380926417',
      location: 'entry.1991252289',
      features: 'entry.115698928',
      photo: 'entry.1630591762',
      contact: 'entry.51745559',
    },
  },
  lost: {
    formId: '1FAIpQLSfG9DIhDU30jBcY6Oozet0bPNW0ERvNYlg02PbdZwjYnV6abA',
    actionUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSfG9DIhDU30jBcY6Oozet0bPNW0ERvNYlg02PbdZwjYnV6abA/formResponse',
    fields: {
      name: 'entry.1654383780',
      animalType: 'entry.1590065011',
      date: 'entry.918330596',
      city: 'entry.870274751',
      location: 'entry.1481854255',
      features: 'entry.37992580',
      photo: 'entry.241711704',
      contact: 'entry.1709750149',
    },
  },
};

// Mapbox GL JS 公開 Token
export const MAPBOX_CONFIG = {
  accessToken:
    'pk.eyJ1IjoiY2hhcmxpZTk2MDkwNiIsImEiOiJjbXd4NHBtZG0wOGQ5MnpwdmNncHIwa2QyIn0.ifA_ianIqcg4TCW6Ym3MzA',
  defaultCenter: [120.9738819, 23.69781],
  defaultZoom: 7.2,
  styles: {
    light: 'mapbox://styles/mapbox/outdoors-v12',
    dark: 'mapbox://styles/mapbox/dark-v11',
  },
};

// 新文易數 API (tag.observe.tw)
export const NEWS_API_CONFIG = {
  baseUrl: 'https://tag.observe.tw',
  endpoints: [
    'https://tag.observe.tw/api/v1/articles?q=%E5%8B%95%E4%BF%9D&hours=720&limit=50',
    'https://tag.observe.tw/api/v1/articles?q=%E6%B5%81%E6%B5%AA%E5%8B%95%E7%89%A9&hours=720&limit=50',
    'https://tag.observe.tw/api/v1/tags/%E8%AA%8D%E9%A4%8A/articles?hours=168&limit=50',
  ],
  attribution: '資料來源：新文易數 tag.observe.tw',
};

// 台灣縣市清單
export const TAIWAN_CITIES = [
  '臺北市',
  '新北市',
  '桃園市',
  '臺中市',
  '臺南市',
  '高雄市',
  '基隆市',
  '新竹市',
  '新竹縣',
  '苗栗縣',
  '彰化縣',
  '南投縣',
  '雲林縣',
  '嘉義市',
  '嘉義縣',
  '屏東縣',
  '宜蘭縣',
  '花蓮縣',
  '臺東縣',
  '澎湖縣',
  '金門縣',
  '連江縣',
];
