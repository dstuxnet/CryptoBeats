import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabaseClient';
import './SearchResults.css';

const CB_MULTIPLIER = 7;

function SearchResults({ 
  query, 
  searchType: initialSearchType, 
  onBack, 
  onPlay, 
  isPlaying, 
  currentBeatId, 
  onGoToDetail,
  onGoToUser 
}) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid');
  const [sortOrder, setSortOrder] = useState('relevance');
  
  const [currentType, setCurrentType] = useState(initialSearchType);

  // --- ESTADOS DE LOS FILTROS ---
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minBpm, setMinBpm] = useState('');
  const [maxBpm, setMaxBpm] = useState('');
  const [selectedKey, setSelectedKey] = useState('');

  useEffect(() => {
    setCurrentType(initialSearchType);
  }, [initialSearchType]);

  // Cargar resultados de Supabase
  useEffect(() => {
    const fetchResults = async () => {
      setLoading(true);
      try {
        if (currentType === 'beats') {
          const { data, error } = await supabase
            .from('beats')
            .select('*')
            .eq('status', 'approved')
            .or(`title.ilike.%${query}%,tags.ilike.%${query}%`);
          
          if (error) throw error;
          
          if (data) {
            const producerIds = [...new Set(data.map(b => b.producer_id))];
            const { data: profiles } = await supabase.from('profiles').select('id, username, avatar_url').in('id', producerIds);
            
            const beatsWithProducers = data.map(beat => ({
              ...beat,
              producer_name: profiles?.find(p => p.id === beat.producer_id)?.username || 'Productor Desconocido'
            }));
            setResults(beatsWithProducers);
          }
        } else {
          const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .ilike('username', `%${query}%`);
          
          if (error) throw error;
          setResults(data || []);
        }
      } catch (err) {
        console.error("Error buscando:", err);
      } finally {
        setLoading(false);
      }
    };

    // Si hay búsqueda, buscar. Si no, limpiar resultados y quitar carga.
    if (query && query.trim() !== '') {
      fetchResults();
    } else {
      setResults([]);
      setLoading(false);
    }
  }, [query, currentType]);

  // Extraer tonalidades dinámicas
  const availableKeys = useMemo(() => {
    if (currentType !== 'beats') return [];
    const keys = results.map(b => b.key).filter(k => k && k.trim() !== '');
    return [...new Set(keys)].sort();
  }, [results, currentType]);

  // Aplicar filtros y ordenamiento (LÓGICA ARREGLADA)
  const processedResults = useMemo(() => {
    let filtered = [...results];

    if (currentType === 'beats') {
      if (minPrice !== '') filtered = filtered.filter(b => (Number(b.price) || 0) >= Number(minPrice));
      if (maxPrice !== '') filtered = filtered.filter(b => (Number(b.price) || 0) <= Number(maxPrice));
      if (minBpm !== '') filtered = filtered.filter(b => (Number(b.bpm) || 0) >= Number(minBpm));
      if (maxBpm !== '') filtered = filtered.filter(b => (Number(b.bpm) || 0) <= Number(maxBpm));
      if (selectedKey !== '') filtered = filtered.filter(b => b.key && b.key.trim() === selectedKey);
    }

    // ORDENAMIENTO ROBUSTO (Evita que se rompa si hay datos nulos)
    return filtered.sort((a, b) => {
      if (sortOrder === 'relevance') return (Number(b.plays) || 0) - (Number(a.plays) || 0);
      if (sortOrder === 'newest') return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      if (sortOrder === 'priceLow') return (Number(a.price) || 0) - (Number(b.price) || 0);
      if (sortOrder === 'priceHigh') return (Number(b.price) || 0) - (Number(a.price) || 0);
      return 0;
    });
  }, [results, currentType, minPrice, maxPrice, minBpm, maxBpm, selectedKey, sortOrder]);

  return (
    <div className="search-results-page animate-fade-in-up">
      
      <div className="search-layout">
        {/* Sidebar de Filtros */}
        <aside className="search-sidebar animate-slide-in-left">
          <h3>Categorías</h3>
          <ul className="category-list">
            <li 
              className={currentType === 'beats' ? 'active' : ''} 
              onClick={() => setCurrentType('beats')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>
              Beats
            </li>
            <li 
              className={currentType === 'users' ? 'active' : ''} 
              onClick={() => setCurrentType('users')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
              Usuarios
            </li>
          </ul>
          
          <hr />
          
          <h3>Filtros</h3>
          
          {currentType === 'beats' && (
            <div className="filter-group animate-fade-in">
              <div className="filter-section">
                <label>BPM</label>
                <div className="filter-inputs">
                  <input type="number" placeholder="Min" value={minBpm} onChange={e => setMinBpm(e.target.value)} />
                  <span>-</span>
                  <input type="number" placeholder="Max" value={maxBpm} onChange={e => setMaxBpm(e.target.value)} />
                </div>
              </div>

              <div className="filter-section">
                <label>Precio ($)</label>
                <div className="filter-inputs">
                  <input type="number" placeholder="Min" value={minPrice} onChange={e => setMinPrice(e.target.value)} />
                  <span>-</span>
                  <input type="number" placeholder="Max" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} />
                </div>
              </div>

              <div className="filter-section">
                <label>Tonalidad</label>
                <select value={selectedKey} onChange={e => setSelectedKey(e.target.value)}>
                  <option value="">Todas</option>
                  {availableKeys.map(k => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </aside>

        {/* Resultados */}
        <main className="search-main">
          
          <div className="search-top-bar">
            <h1 className="search-title animate-fade-in">
              {currentType === 'beats' ? 'Beats' : 'Usuarios'} 
              
              {/* Espaciado reducido a 1px */}
              <span className="search-query-badge" style={{ letterSpacing: '1px' }}>
                {query}
              </span>
            </h1>
            
            <div className="search-toolbar animate-fade-in">
              {currentType === 'beats' && (
                <select 
                  className="sort-select" 
                  value={sortOrder} 
                  onChange={(e) => setSortOrder(e.target.value)}
                >
                  <option value="relevance">Ordenar por: Relevancia</option>
                  <option value="newest">Más recientes</option>
                  <option value="priceLow">Precio: Menor a Mayor</option>
                  <option value="priceHigh">Precio: Mayor a Menor</option>
                </select>
              )}

              {currentType === 'beats' && (
                <div className="view-toggle">
                  <button className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
                  </button>
                  <button className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Contenedor de Resultados */}
          {loading ? (
            <div className="loading-state animate-fade-in">
              <div className="spinner"></div>
              <p>Cargando resultados...</p>
            </div>
          ) : processedResults.length === 0 ? (
            <div className="no-results animate-fade-in">
              <svg width="50" height="50" viewBox="0 0 24 24" fill="none" stroke="#71717a" strokeWidth="1.5"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              <h3>No se encontraron resultados</h3>
              <p>Intenta con otros términos o ajusta los filtros.</p>
            </div>
          ) : (
            <div className={`results-container ${currentType === 'users' ? 'users-grid' : viewMode}`}>
              {processedResults.map((item, index) => {
                // Animación en cascada (Stagger)
                const animDelay = `${Math.min(index * 0.05, 0.5)}s`;

                if (currentType === 'beats') {
                  // PROTECCIÓN CONTRA DATOS NULOS
                  const price = Number(item.price) || 0;
                  const discount = Number(item.discount) || 0;
                  const finalPrice = discount > 0 
                    ? (price - (price * (discount / 100))).toFixed(2) 
                    : price.toFixed(2);
                  
                  return (
                    <div 
                      className={`result-card-beat animate-pop-in ${viewMode}`} 
                      key={item.id} 
                      style={{ animationDelay: animDelay }}
                    >
                      <div className="cover-wrapper" onClick={() => onPlay(item)}>
                        <img src={item.cover_url || 'https://via.placeholder.com/150'} alt={item.title || 'Beat'} />
                        <div className={`play-overlay ${currentBeatId === item.id && isPlaying ? 'playing' : ''}`}>
                          {currentBeatId === item.id && isPlaying ? (
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="white"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                          ) : (
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>
                          )}
                        </div>
                      </div>

                      <div className="info" onClick={() => onGoToDetail(item)}>
                        <h4>{item.title || 'Sin título'}</h4>
                        <p>{item.producer_name} <span className="dot">•</span> {item.bpm || 0} BPM</p>
                      </div>

                      <div className="actions">
                        <button className="price-btn">${finalPrice}</button>
                      </div>
                    </div>
                  );
                } else {
                  // TARJETA DE USUARIO (PROTECCIÓN CONTRA USERNAME NULO)
                  const initial = item.username ? item.username.charAt(0).toUpperCase() : '?';
                  
                  return (
                    <div 
                      className="result-card-user animate-pop-in" 
                      key={item.id} 
                      onClick={() => onGoToUser(item.id)}
                      style={{ animationDelay: animDelay }}
                    >
                      <div className="user-avatar-large">
                        {item.avatar_url ? (
                          <img src={item.avatar_url} alt={item.username || 'Usuario'} />
                        ) : (
                          initial
                        )}
                      </div>
                      <h3>{item.username || 'Usuario Anónimo'}</h3>
                      <p className="user-location">{item.location || 'Productor'}</p>
                    </div>
                  );
                }
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default SearchResults;