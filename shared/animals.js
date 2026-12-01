/* 동물 그림 16개 (원아 카드) · 누리과정 5개 영역 */
window.ANIMALS = [
  { id: 'rabbit',  emoji: '🐰', name: '토끼',   color: '#F9C6D3' },
  { id: 'lion',    emoji: '🦁', name: '사자',   color: '#FCE38A' },
  { id: 'bear',    emoji: '🐻', name: '곰',     color: '#E8C9A9' },
  { id: 'cat',     emoji: '🐱', name: '고양이', color: '#FFD8B1' },
  { id: 'dog',     emoji: '🐶', name: '강아지', color: '#D9C2F0' },
  { id: 'panda',   emoji: '🐼', name: '판다',   color: '#D6E4E5' },
  { id: 'fox',     emoji: '🦊', name: '여우',   color: '#FFC4A3' },
  { id: 'tiger',   emoji: '🐯', name: '호랑이', color: '#FFE0A3' },
  { id: 'frog',    emoji: '🐸', name: '개구리', color: '#C8EBC0' },
  { id: 'pig',     emoji: '🐷', name: '돼지',   color: '#FFD1DC' },
  { id: 'monkey',  emoji: '🐵', name: '원숭이', color: '#E6D3B3' },
  { id: 'chick',   emoji: '🐥', name: '병아리', color: '#FFF3A3' },
  { id: 'penguin', emoji: '🐧', name: '펭귄',   color: '#BFDFFF' },
  { id: 'koala',   emoji: '🐨', name: '코알라', color: '#D3D9E6' },
  { id: 'whale',   emoji: '🐳', name: '고래',   color: '#B5E6F2' },
  { id: 'unicorn', emoji: '🦄', name: '유니콘', color: '#E9D1FF' }
];

window.animalOf = function (id) {
  return window.ANIMALS.find(a => a.id === id) || { id: '', emoji: '🙂', name: '', color: '#EEEEEE' };
};

window.AREAS = ['신체운동·건강', '의사소통', '사회관계', '예술경험', '자연탐구'];
