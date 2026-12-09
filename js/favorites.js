// 我的收藏：用 localStorage 存在使用者自己的瀏覽器，不會上傳
const FAVORITES_KEY = 'strayhome-favorites';

export function favoriteKey(source, id) {
  return `${source}:${id}`;
}

export function getFavorites() {
  try {
    const list = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveFavorites(list) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('strayhome:favoriteschange', { detail: { count: list.length } }));
}

export function isFavorite(source, id) {
  const key = favoriteKey(source, id);
  return getFavorites().some((f) => f.key === key);
}

export function getFavoriteHref(fav) {
  return `pet.html?source=${encodeURIComponent(fav.source)}&id=${encodeURIComponent(fav.id)}`;
}

// 傳入卡片快照（source、id、name、animalType、photoUrl、subtitle），回傳切換後是否為收藏
export function toggleFavorite(snapshot) {
  const key = favoriteKey(snapshot.source, snapshot.id);
  const list = getFavorites();
  const idx = list.findIndex((f) => f.key === key);
  if (idx >= 0) {
    list.splice(idx, 1);
    saveFavorites(list);
    return false;
  }
  list.unshift({
    key,
    source: snapshot.source,
    id: snapshot.id,
    name: snapshot.name || '',
    animalType: snapshot.animalType || '',
    photoUrl: snapshot.photoUrl || '',
    subtitle: snapshot.subtitle || '',
    addedAt: new Date().toISOString(),
  });
  saveFavorites(list);
  return true;
}

export function removeFavorite(key) {
  saveFavorites(getFavorites().filter((f) => f.key !== key));
}

export function clearFavorites() {
  saveFavorites([]);
}

// 政府待領養動物 / 民眾通報 → 收藏快照
export function govPetSnapshot(pet) {
  return {
    source: 'gov',
    id: pet.acceptNum || pet.id,
    name: pet.breed,
    animalType: pet.animalType,
    photoUrl: pet.photoUrl,
    subtitle: pet.shelterName,
  };
}

export function reportSnapshot(item) {
  return {
    source: item.source,
    id: item.id,
    name: item.name,
    animalType: item.animalType,
    photoUrl: item.photoUrl,
    subtitle: `${item.sourceLabel} · ${item.city || ''}`.trim(),
  };
}
