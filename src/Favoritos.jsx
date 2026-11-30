import React, { useState } from 'react';
import './Favoritos.css';

function Favoritos({ 
  favorites, 
  onBack, 
  onPlay, 
  isPlaying, 
  currentBeatId, 
  onToggleFavorite, 
  session,
  onGoToDetail 
}) {
  const [sortOrder, setSortOrder] = useState('recent');
  const [searchQuery, setSearchQuery] = useState('');
  
  // --- ESTADOS PARA LA ALERTA DE QUITAR FAVORITO ---
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [beatToRemove, setBeatToRemove] = useState(null);

  // Lógica de ordenamiento y búsqueda
  const filteredAndSorted = [...favorites]
    .filter(beat => 
      (beat.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (beat.producer_name || '').toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => {
      if (sortOrder === 'recent') return new Date(b.added_to_favorites_at || b.created_at) - new Date(a.added_to_favorites_at || a.created_at);
      if (sortOrder === 'oldest') return new Date(a.added_to_favorites_at || a.created_at) - new Date(b.added_to_favorites_at || b.created_at);
      if (sortOrder === 'priceLow') return a.price - b.price;
      if (sortOrder === 'priceHigh') return b.price - a.price;
      return 0;
    });

  // --- FUNCIONES PARA EL MODAL ---
  const handleHeartClick = (beat, e) => {
    e.stopPropagation(); // Evita ir al detalle al darle al corazón
    setBeatToRemove(beat);
    setShowRemoveModal(true);
  };

  const confirmRemove = () => {
    if (beatToRemove) {
      onToggleFavorite(beatToRemove.id);
    }
    setShowRemoveModal(false);
    setBeatToRemove(null);
  };

  return (
    <div className="favorites-page">
      
      {/* MODAL DE CONFIRMACIÓN */}
      {showRemoveModal && (
        <div className="custom-modal-overlay">
          <div className="custom-modal">
            <h3>¿Quitar de Favoritos?</h3>
            <p>¿Estás seguro de que quieres quitar <strong>"{beatToRemove?.title}"</strong> de tu lista de favoritos?</p>
            <div className="custom-modal-buttons">
              <button className="btn-modal-cancel" onClick={() => setShowRemoveModal(false)}>Cancelar</button>
              <button className="btn-modal-danger" onClick={confirmRemove}>Sí, quitar</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="favorites-header">
        <button onClick={onBack} className="back-btn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
          Volver
        </button>
        <h1>Beats Favoritos</h1>
      </div>

      {/* Barra de herramientas */}
      <div className="favorites-toolbar">
        <div className="search-container">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#aaa" strokeWidth="2" style={{ marginRight: '10px' }}><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          <input 
            type="text" 
            placeholder="Buscar en favoritos..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="sort-container">
          <span>Ordenar por:</span>
          <select 
            value={sortOrder} 
            onChange={(e) => setSortOrder(e.target.value)}
          >
            <option value="recent">Añadidos recientemente</option>
            <option value="oldest">Más antiguos</option>
            <option value="priceLow">Precio: Menor a Mayor</option>
            <option value="priceHigh">Precio: Mayor a Menor</option>
          </select>
        </div>
      </div>

      {/* Lista de Beats */}
      {filteredAndSorted.length === 0 ? (
        <div className="empty-favorites">
          <p>No tienes beats favoritos aún o no coinciden con la búsqueda.</p>
        </div>
      ) : (
        <div className="favorites-list">
          {filteredAndSorted.map((beat, index) => {
            const isThisPlaying = currentBeatId === beat.id && isPlaying;
            
            const discountInfo = beat.discount > 0
              ? {
                  final: (beat.price - beat.price * (beat.discount / 100)).toFixed(2),
                  discount: beat.discount,
                }
              : null;

            return (
              <div 
                key={beat.id} 
                className="favorite-row" 
                onClick={() => onGoToDetail(beat)}
              >
                {/* Número y Portada */}
                <div className="favorite-info-left">
                  <span className="favorite-number">{index + 1}</span>
                  
                  <div 
                    className="favorite-cover-container"
                    onClick={(e) => {
                      e.stopPropagation(); 
                      onPlay(beat);
                    }}
                  >
                    <img src={beat.cover_url || 'https://via.placeholder.com/60'} alt={beat.title} />
                    <div className={`play-overlay ${isThisPlaying ? 'playing' : ''}`}>
                      {isThisPlaying ? (
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="white"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                      ) : (
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>
                      )}
                    </div>
                  </div>

                  {/* Info del Beat */}
                  <div className="favorite-details">
                    <div className="favorite-title-row">
                      <h3>{beat.title}</h3>
                      {beat.tags && (
                        <div className="favorite-tags">
                          {beat.tags.split(',').slice(0, 2).map((tag, i) => (
                            <span key={i}>#{tag.trim()}</span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="favorite-meta">
                      <span>{beat.producer_name}</span>
                      <span>•</span>
                      <span>{beat.bpm} BPM</span>
                    </div>
                  </div>
                </div>

                {/* Acciones */}
                <div className="favorite-actions">
                  
                  {/* Botón Precio con Descuento */}
                  <div className="favorite-price-wrapper">
                    {discountInfo && (
                      <span className="favorite-discount-badge">
                        -{discountInfo.discount}%
                      </span>
                    )}
                    <button 
                      className="favorite-buy-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onGoToDetail(beat); 
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                      ${discountInfo ? discountInfo.final : beat.price}
                    </button>
                  </div>

                  {/* Botón Corazón */}
                  <button 
                    className="favorite-heart-btn"
                    onClick={(e) => handleHeartClick(beat, e)} 
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                  </button>
                </div>

              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Favoritos;