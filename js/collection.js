// ============================================================================
// BattleEgg Portal - Manajemen Koleksi Pet
// ============================================================================

const STORAGE_KEYS = {
  ACTIVE_PET: 'battleegg_active_pet',
  COLLECTION: 'battleegg_collection',
};

// Dapatkan pet aktif
export function getActivePet() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.ACTIVE_PET);
    return data ? JSON.parse(data) : null;
  } catch (err) {
    console.warn('Gagal membaca pet aktif:', err);
    return null;
  }
}

// Simpan pet aktif
export function saveActivePet(pet) {
  try {
    if (pet === null) {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_PET);
    } else {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PET, JSON.stringify(pet));
    }
    return true;
  } catch (err) {
    console.error('Gagal menyimpan pet aktif:', err);
    return false;
  }
}

// Dapatkan koleksi
export function getCollection() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.COLLECTION);
    return data ? JSON.parse(data) : [];
  } catch (err) {
    console.warn('Gagal membaca koleksi:', err);
    return [];
  }
}

// Simpan koleksi
export function saveCollection(collection) {
  try {
    localStorage.setItem(STORAGE_KEYS.COLLECTION, JSON.stringify(collection));
    return true;
  } catch (err) {
    console.error('Gagal menyimpan koleksi:', err);
    return false;
  }
}

// Hapus entry dari koleksi (admin/debug only)
export function removeFromCollection(index) {
  const collection = getCollection();
  if (index >= 0 && index < collection.length) {
    collection.splice(index, 1);
    saveCollection(collection);
    return true;
  }
  return false;
}

// Reset koleksi (admin/debug only)
export function resetCollection() {
  saveCollection([]);
}

// Export koleksi ke JSON string
export function exportCollection() {
  const collection = getCollection();
  return JSON.stringify(collection, null, 2);
}

// Import koleksi dari JSON string
export function importCollection(jsonString) {
  try {
    const data = JSON.parse(jsonString);
    if (!Array.isArray(data)) {
      throw new Error('Format tidak valid');
    }
    saveCollection(data);
    return true;
  } catch (err) {
    console.error('Gagal import koleksi:', err);
    return false;
  }
}

// Hitung statistik koleksi
export function getCollectionStats() {
  const collection = getCollection();
  const stats = {
    total: collection.length,
    uniquePaths: new Set(collection.map((entry) => entry.pathId)).size,
    uniqueSkins: new Set(collection.map((entry) => entry.skinId)).size,
    oldestEntry: null,
    newestEntry: null,
  };

  if (collection.length > 0) {
    const sorted = [...collection].sort((a, b) => a.completedAt - b.completedAt);
    stats.oldestEntry = sorted[0];
    stats.newestEntry = sorted[sorted.length - 1];
  }

  return stats;
}