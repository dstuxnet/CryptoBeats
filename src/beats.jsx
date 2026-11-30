import React, { useState, useMemo, useEffect, useRef } from 'react';
import './beats.css';

// Multiplicador de USDT a CB
const CB_MULTIPLIER = 7;

function Beats({ 
  beats, 
  onPlay, 
  isPlaying, 
  currentBeatId, 
  onGoToDetail, 
  onToggleFavorite, 
  favorites,
  onBack
}) {
  // --- ESTADOS DE FILTROS ---
  const [selectedTags, setSelectedTags] = useState([]);
  const [tagSearchQuery, setTagSearchQuery] = useState('');
  const [tagSeed, setTagSeed] = useState(0); // Semilla para mezclar tags
  const [sortOrder, setSortOrder] = useState('recent');
  
  // Estados para los menús desplegables
  const [activeDropdown, setActiveDropdown] = useState(null); 
  const dropdownRef = useRef(null);
  const tagsContainerRef = useRef(null); // Ref para medir si los tags desbordan
  const [showFade, setShowFade] = useState(false); // Controla el desvanecimiento

  // Estados de los filtros específicos
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [priceCheckbox, setPriceCheckbox] = useState({ under20: false, free: false, exclusive: false });
  
  const [bpmMin, setBpmMin] = useState('');
  const [bpmMax, setBpmMax] = useState('');
  
  const [selectedKeys, setSelectedKeys] = useState([]);

  // Cerrar menús al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 1. Extraer todos los tags disponibles
  const allAvailableTags = useMemo(() => {
    const tagSet = new Set();
    beats.forEach(beat => {
      if (beat.tags) {
        beat.tags.split(',').forEach(tag => {
          const cleanTag = tag.trim().toLowerCase();
          if (cleanTag) tagSet.add(cleanTag);
        });
      }
    });
    return Array.from(tagSet);
  }, [beats]);

  // 2. Lógica para mostrar los tags (Buscador o Mezcla aleatoria)
  const displayedTags = useMemo(() => {
    if (tagSearchQuery) {
      return allAvailableTags.filter(t => t.includes(tagSearchQuery.toLowerCase())).slice(0, 15);
    }
    // Mezclar tags aleatoriamente cada vez que cambie tagSeed
    const shuffled = [...allAvailableTags].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, 12);
  }, [allAvailableTags, tagSearchQuery, tagSeed]);

  // 3. Efecto para detectar si los tags ocupan más espacio del contenedor
  useEffect(() => {
    const checkOverflow = () => {
      if (tagsContainerRef.current) {
        const { scrollWidth, clientWidth } = tagsContainerRef.current;
        // Si el contenido es más ancho que el contenedor, activamos el fade
        setShowFade(scrollWidth > clientWidth + 5); // +5 para un pequeño margen de error
      }
    };
    
    // Ejecutar después de que se rendericen los tags
    checkOverflow();
    
    window.addEventListener('resize', checkOverflow);
    return () => window.removeEventListener('resize', checkOverflow);
  }, [displayedTags]);

  // 4. Extraer Tonalidades (Keys) dinámicas
  const availableKeys = useMemo(() => {
    const keySet = new Set();
    beats.forEach(beat => {
      if (beat.key && beat.key.trim()) {
        keySet.add(beat.key.trim());
      }
    });
    return Array.from(keySet);
  }, [beats]);

  // Lógica de filtrado final
  const filteredBeats = useMemo(() => {
    return beats.filter(beat => {
      // Filtro de Tags (Múltiple)
      const matchesTag = selectedTags.length === 0 
        ? true 
        : selectedTags.some(tag => (beat.tags || '').toLowerCase().includes(tag));
      
      // Filtro de Precio
      let matchesPrice = true;
      if (priceMin !== '' && beat.price < Number(priceMin)) matchesPrice = false;
      if (priceMax !== '' && beat.price > Number(priceMax)) matchesPrice = false;
      
      if (priceCheckbox.free && beat.price !== 0) matchesPrice = false;
      if (priceCheckbox.under20 && beat.price >= 20) matchesPrice = false;

      // Filtro de BPM
      let matchesBpm = true;
      if (bpmMin !== '' && beat.bpm < Number(bpmMin)) matchesBpm = false;
      if (bpmMax !== '' && beat.bpm > Number(bpmMax)) matchesBpm = false;

      // Filtro de Tonalidad (Múltiple)
      const matchesKey = selectedKeys.length === 0 
        ? true 
        : selectedKeys.includes(beat.key?.trim());

      return matchesTag && matchesPrice && matchesBpm && matchesKey;
    }).sort((a, b) => {
      if (sortOrder === 'recent') return new Date(b.created_at) - new Date(a.created_at);
      if (sortOrder === 'priceLow') return a.price - b.price;
      if (sortOrder === 'priceHigh') return b.price - a.price;
      return 0;
    });
  }, [beats, selectedTags, sortOrder, priceMin, priceMax, priceCheckbox, bpmMin, bpmMax, selectedKeys]);

  const clearAllFilters = () => {
    setSelectedTags([]);
    setTagSearchQuery('');
    setPriceMin(''); setPriceMax(''); setPriceCheckbox({ under20: false, free: false, exclusive: false });
    setBpmMin(''); setBpmMax('');
    setSelectedKeys([]);
  };

  const toggleTag = (tag) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter(t => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const toggleKey = (key) => {
    if (selectedKeys.includes(key)) {
      setSelectedKeys(selectedKeys.filter(k => k !== key));
    } else {
      setSelectedKeys([...selectedKeys, key]);
    }
  };

  const hasActiveFilters = selectedTags.length > 0 || priceMin || priceMax || priceCheckbox.under20 || priceCheckbox.free || bpmMin || bpmMax || selectedKeys.length > 0;

  return (
    <div className="beats-page">
      
      {/* --- HEADER: TÍTULO CENTRADO Y BOTÓN A LA DERECHA --- */}
      <div className="beats-header-container">
        <h1>Explorar Beats</h1>
        <button className="back-btn" onClick={onBack}>
          ← Volver al inicio
        </button>
      </div>

      {/* --- SECCIÓN DE FILTROS --- */}
      <div className="beatstars-filters" ref={dropdownRef}>
        
        {/* Fila 1: Buscador de Tags + Tags + Botón Refresh */}
        <div className="tags-row">
          
          {/* Mini Buscador de Tags */}
          <div className="tag-search-input">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a1a1aa" strokeWidth="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            <input 
              type="text" 
              placeholder="Buscar tags..." 
              value={tagSearchQuery}
              onChange={(e) => setTagSearchQuery(e.target.value)}
            />
            {tagSearchQuery && (
              <button className="clear-tag-search" onClick={() => setTagSearchQuery('')}>×</button>
            )}
          </div>

          {/* Contenedor de Tags con Efecto Fade Condicional */}
          <div className={`tags-scroll-wrapper ${showFade ? 'has-fade' : ''}`} ref={tagsContainerRef}>
            <div className="tags-scroll">
              {displayedTags.map(tag => (
                <button 
                  key={tag} 
                  className={`filter-pill ${selectedTags.includes(tag) ? 'active' : ''}`}
                  onClick={() => toggleTag(tag)}
                >
                  {tag.charAt(0).toUpperCase() + tag.slice(1)}
                </button>
              ))}
              {displayedTags.length === 0 && <span className="no-tags-found">No se encontraron tags.</span>}
            </div>
          </div>

          <button className="refresh-btn" onClick={() => setTagSeed(prev => prev + 1)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 4v6h-6"></path><path d="M1 20v-6h6"></path><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
            Refrescar
          </button>
        </div>

        {/* Fila 2: Dropdowns de Filtros */}
        <div className="dropdowns-row">
          
          {/* Dropdown: Precio */}
          <div className="filter-dropdown-container">
            <button className={`dropdown-trigger ${(priceMin || priceMax || priceCheckbox.under20 || priceCheckbox.free) ? 'active-filter' : ''}`} onClick={() => setActiveDropdown(activeDropdown === 'price' ? null : 'price')}>
              Precio <span className="arrow">▼</span>
            </button>
            {activeDropdown === 'price' && (
              <div className="dropdown-menu price-menu">
                <div className="price-inputs">
                  <input type="number" placeholder="$0" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} />
                  <span>-</span>
                  <input type="number" placeholder="$9,999" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} />
                </div>
                <div className="price-checkboxes">
                  <label className="checkbox-label">
                    <input type="checkbox" checked={priceCheckbox.under20} onChange={(e) => setPriceCheckbox({...priceCheckbox, under20: e.target.checked})} />
                    <span className="checkmark"></span> Menos de $20
                  </label>
                  <label className="checkbox-label">
                    <input type="checkbox" checked={priceCheckbox.free} onChange={(e) => setPriceCheckbox({...priceCheckbox, free: e.target.checked})} />
                    <span className="checkmark"></span> Gratis
                  </label>
                  <label className="checkbox-label">
                    <input type="checkbox" checked={priceCheckbox.exclusive} onChange={(e) => setPriceCheckbox({...priceCheckbox, exclusive: e.target.checked})} />
                    <span className="checkmark"></span> Solo exclusivos
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Dropdown: BPM */}
          <div className="filter-dropdown-container">
            <button className={`dropdown-trigger ${(bpmMin || bpmMax) ? 'active-filter' : ''}`} onClick={() => setActiveDropdown(activeDropdown === 'bpm' ? null : 'bpm')}>
              BPM <span className="arrow">▼</span>
            </button>
            {activeDropdown === 'bpm' && (
              <div className="dropdown-menu">
                <div className="price-inputs" style={{ marginBottom: 0 }}>
                  <input type="number" placeholder="Min" value={bpmMin} onChange={(e) => setBpmMin(e.target.value)} />
                  <span>-</span>
                  <input type="number" placeholder="Max" value={bpmMax} onChange={(e) => setBpmMax(e.target.value)} />
                </div>
              </div>
            )}
          </div>

          {/* Dropdown: Tonalidad (Key Dinámica) */}
          <div className="filter-dropdown-container">
            <button className={`dropdown-trigger ${selectedKeys.length > 0 ? 'active-filter' : ''}`} onClick={() => setActiveDropdown(activeDropdown === 'key' ? null : 'key')}>
              Tonalidad <span className="arrow">▼</span>
            </button>
            {activeDropdown === 'key' && (
              <div className="dropdown-menu key-menu">
                <div className="key-list">
                  {availableKeys.length > 0 ? availableKeys.map(key => (
                    <label key={key} className="checkbox-label">
                      <input type="checkbox" checked={selectedKeys.includes(key)} onChange={() => toggleKey(key)} />
                      <span className="checkmark"></span> {key}
                    </label>
                  )) : (
                    <span style={{color: '#a1a1aa', fontSize: '13px', padding: '10px'}}>No hay tonalidades</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sort Dropdown */}
          <div className="filter-dropdown-container" style={{ marginLeft: 'auto' }}>
             <select className="sort-select" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}>
              <option value="recent">Más recientes</option>
              <option value="priceLow">Precio: Menor a Mayor</option>
              <option value="priceHigh">Precio: Mayor a Menor</option>
            </select>
          </div>

        </div>

        {/* Filtros Activos (Badges) */}
        {hasActiveFilters && (
          <div className="active-filters-bar">
            <span>Filtros activos:</span>
            {selectedTags.map(tag => (
              <div key={tag} className="active-badge">Tag: {tag} <button onClick={() => toggleTag(tag)}>×</button></div>
            ))}
            {selectedKeys.map(key => (
              <div key={key} className="active-badge">Key: {key} <button onClick={() => toggleKey(key)}>×</button></div>
            ))}
            {priceMin && <div className="active-badge">Min: ${priceMin} <button onClick={() => setPriceMin('')}>×</button></div>}
            {priceMax && <div className="active-badge">Max: ${priceMax} <button onClick={() => setPriceMax('')}>×</button></div>}
            {bpmMin && <div className="active-badge">BPM Min: {bpmMin} <button onClick={() => setBpmMin('')}>×</button></div>}
            {bpmMax && <div className="active-badge">BPM Max: {bpmMax} <button onClick={() => setBpmMax('')}>×</button></div>}
            
            <button className="clear-all-text" onClick={clearAllFilters}>Limpiar todo</button>
          </div>
        )}
      </div>

      {/* --- GRID DE BEATS --- */}
      <div className="explore-beats-grid">
        {filteredBeats.length === 0 ? (
          <div className="no-results">
            <h3>No se encontraron beats</h3>
            <p>Intenta ajustar tus filtros.</p>
          </div>
        ) : (
          filteredBeats.map((beat, index) => {
            const isThisPlaying = currentBeatId === beat.id && isPlaying;
            const isFavorite = favorites.some(f => f.id === beat.id);
            const hasDiscount = beat.discount > 0;
            
            const finalPrice = hasDiscount ? (beat.price - (beat.price * (beat.discount / 100))).toFixed(2) : beat.price.toFixed(2);
            // Cálculo del precio en CB
            const finalPriceCB = Math.round(Number(finalPrice) * CB_MULTIPLIER);

            return (
              <div className="explore-beat-card" key={beat.id} style={{ animationDelay: `${Math.min(index * 0.05, 0.5)}s` }}>
                <div className="explore-cover-wrapper" onClick={() => onPlay(beat)}>
                  <img src={beat.cover_url || 'https://via.placeholder.com/300'} alt={beat.title} className="explore-cover" />
                  <div className={`explore-play-overlay ${isThisPlaying ? 'playing' : ''}`}>
                    {isThisPlaying ? (
                      <svg width="50" height="50" viewBox="0 0 24 24" fill="white"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                    ) : (
                      <svg width="50" height="50" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>
                    )}
                  </div>
                  {hasDiscount && <div className="explore-discount-badge">-{beat.discount}% OFF</div>}
                  <button className={`explore-heart-btn ${isFavorite ? 'active' : ''}`} onClick={(e) => { e.stopPropagation(); onToggleFavorite(beat.id, e); }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill={isFavorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                  </button>
                </div>
                <div className="explore-beat-info" onClick={() => onGoToDetail(beat)}>
                  <h3 title={beat.title}>{beat.title}</h3>
                  <p className="explore-producer">{beat.producer_name}</p>
                  
                  {/* AQUÍ ESTÁ EL PRECIO ACTUALIZADO CON EL CB */}
                  <div className="explore-bottom-row">
                    <div className="explore-prices">
                      <span className="explore-price">${finalPrice} <small style={{fontSize: '10px', color: '#a1a1aa'}}>USDT</small></span>
                      <span className="explore-price-cb">{finalPriceCB} CB</span>
                    </div>
                    <span className="explore-bpm">{beat.bpm} BPM</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default Beats;