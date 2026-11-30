import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient'; 
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { filebase } from './filebaseClient';
import './History.css';

function History({ 
  session, 
  onBack, 
  onGoToDetail,
  stopGlobalPlayer 
}) {
  const [historyBeats, setHistoryBeats] = useState([]);
  const [loading, setLoading] = useState(true);

  // --- ESTADOS PARA EL REPRODUCTOR LOCAL ---
  const [localPlayingId, setLocalPlayingId] = useState(null);
  const [progress, setProgress] = useState(0);
  const audioRef = useRef(null);

  // --- ESTADOS PARA MODALES Y ANIMACIONES ---
  const [modal, setModal] = useState({ isOpen: false, type: null, beatId: null });
  const [deletingId, setDeletingId] = useState(null); // Para animar la salida del beat

  useEffect(() => {
    const fetchHistory = async () => {
      if (!session?.user?.id) {
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from('listening_history')
          .select(`
            played_at,
            beats (*)
          `)
          .eq('user_id', session.user.id)
          .order('played_at', { ascending: false });

        if (error) throw error;
        
        const creatorIds = [...new Set(data.map(item => item.beats?.user_id || item.beats?.producer_id).filter(Boolean))];
        let profilesMap = {};
        
        if (creatorIds.length > 0) {
          const { data: profilesData } = await supabase
            .from('profiles')
            .select('id, username')
            .in('id', creatorIds);

          if (profilesData) {
            profilesData.forEach(profile => {
              profilesMap[profile.id] = profile.username;
            });
          }
        }

        const formattedData = data.map(item => {
          const beat = item.beats || {};
          const username = profilesMap[beat.user_id || beat.producer_id] || beat.producer_name || 'Desconocido';
          
          return {
            ...beat,
            played_at: item.played_at,
            username: username
          };
        });

        setHistoryBeats(formattedData);
      } catch (err) {
        console.error('Error cargando historial:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();
  }, [session]);

  // --- LÓGICA DE MODALES ---
  const openModal = (type, beatId = null) => {
    setModal({ isOpen: true, type, beatId });
  };

  const closeModal = () => {
    setModal({ isOpen: false, type: null, beatId: null });
  };

  const confirmAction = async () => {
    if (modal.type === 'clear-all') {
      await handleClearHistory();
    } else if (modal.type === 'delete-one') {
      await handleDeleteSingleBeat(modal.beatId);
    }
    closeModal();
  };

  // --- LÓGICA DE BORRADO (CON ANIMACIONES) ---
  const handleClearHistory = async () => {
    try {
      await supabase.from('listening_history').delete().eq('user_id', session.user.id);
      setHistoryBeats([]);
      setLocalPlayingId(null);
    } catch (err) {
      console.error('Error al limpiar historial:', err);
    }
  };

  const handleDeleteSingleBeat = async (beatId) => {
    // 1. Activamos la animación de salida
    setDeletingId(beatId);
    
    // 2. Esperamos que termine la animación CSS para borrar del estado y de Supabase
    setTimeout(async () => {
      try {
        await supabase
          .from('listening_history')
          .delete()
          .match({ user_id: session.user.id, beat_id: beatId });
        
        setHistoryBeats(prev => prev.filter(b => b.id !== beatId));
        if (localPlayingId === beatId && audioRef.current) {
          audioRef.current.pause();
          setLocalPlayingId(null);
        }
      } catch (err) {
        console.error('Error al borrar el beat:', err);
      } finally {
        setDeletingId(null);
      }
    }, 300); // 300ms coincide con la duración de la animación CSS
  };

  // --- LÓGICA DE REPRODUCCIÓN LOCAL ---
  const playLocalBeat = async (beat) => {
    if (stopGlobalPlayer) stopGlobalPlayer(); 

    if (localPlayingId === beat.id) {
      if (audioRef.current.paused) {
        audioRef.current.play();
      } else {
        audioRef.current.pause();
      }
      return;
    }

    setLocalPlayingId(beat.id);
    setProgress(0);

    try {
      const fileKey = beat.preview_url.split('mixut-previews.s3.filebase.io/')[1];
      if (!fileKey) throw new Error("URL de preview inválida");

      const command = new GetObjectCommand({
        Bucket: 'mixut-previews',
        Key: fileKey,
      });
      const signedUrl = await getSignedUrl(filebase, command, { expiresIn: 3600 });

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = signedUrl;
        audioRef.current.load();
        audioRef.current.play().catch(e => console.log("Error reproduciendo:", e));
      }
    } catch (error) {
      console.error("Error generando URL firmada:", error);
      setLocalPlayingId(null);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      const duration = audioRef.current.duration;
      if (duration) setProgress((current / duration) * 100);
    }
  };

  const handleAudioEnded = () => {
    setLocalPlayingId(null);
    setProgress(0);
  };

  // --- FORMATEADOR DE FECHA ---
  const formatDate = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('es-ES', { 
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' 
    }).format(date);
  };

  const heroBeats = historyBeats.slice(0, 4);

  return (
    <div className="history-page">
      <audio 
        ref={audioRef} 
        onTimeUpdate={handleTimeUpdate} 
        onEnded={handleAudioEnded} 
      />

      {/* --- MODAL PERSONALIZADO --- */}
      {modal.isOpen && (
        <div className="custom-modal-overlay animate-fade-in">
          <div className="custom-modal animate-scale-in">
            <div className="modal-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18"></path>
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
              </svg>
            </div>
            <h3>Confirmar acción</h3>
            <p>
              {modal.type === 'clear-all' 
                ? '¿Estás seguro de que quieres borrar TODO tu historial de reproducción?' 
                : '¿Estás seguro de que quieres eliminar este beat de tu historial?'}
            </p>
            <div className="modal-actions">
              <button className="btn-modal-cancel" onClick={closeModal}>Cancelar</button>
              <button className="btn-modal-confirm" onClick={confirmAction}>Sí, borrar</button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="history-loading animate-fade-in">
          <div className="spinner"></div>
          <p>Cargando tu historial...</p>
        </div>
      ) : historyBeats.length === 0 ? (
        
        /* --- PANTALLA VACÍA (SIN BOTÓN VOLVER) --- */
        <div className="history-empty-container animate-scale-in">
          <div className="empty-icon-wrapper">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13"></path>
              <circle cx="6" cy="18" r="3"></circle>
              <circle cx="18" cy="16" r="3"></circle>
            </svg>
          </div>
          <h2>Aún no has escuchado nada</h2>
          <p>Parece que no has explorado nuestra biblioteca todavía. Los beats que reproduzcas aparecerán aquí para que los encuentres fácilmente cuando quieras.</p>
          <button className="btn-explore" onClick={onBack}>
            Explorar Beats
          </button>
        </div>

      ) : (
        <div className="history-content animate-fade-in">
          
          {/* --- BANNER SUPERIOR TIPO BEATSTARS --- */}
          <div className="history-hero" onClick={onBack} title="Volver al inicio" style={{ cursor: 'pointer' }}>
            <div 
              className="history-hero-bg" 
              style={{ backgroundImage: `url(${heroBeats[0]?.cover_url})` }}
            ></div>
            
            <div className="history-hero-content">
              <div className="hero-cover-grid">
                {heroBeats.map((beat, idx) => (
                  <img key={idx} src={beat.cover_url || 'https://via.placeholder.com/100'} alt="cover" />
                ))}
              </div>
              <div className="hero-text">
                <div className="hero-brand">CryptoBeats</div>
                <h1>Continuar escuchando</h1>
              </div>
            </div>
          </div>

          <div className="history-actions-top">
            <span>{historyBeats.length} {historyBeats.length === 1 ? 'beat escuchado' : 'beats escuchados'}</span>
            <button className="btn-clear-history" onClick={() => openModal('clear-all')}>
              Borrar historial
            </button>
          </div>

          {/* --- LISTA DE CANCIONES --- */}
          <div className="history-list">
            {historyBeats.map((beat, index) => {
              const isThisPlaying = localPlayingId === beat.id;
              const hasDiscount = beat.discount > 0;
              const finalPrice = hasDiscount ? (beat.price - (beat.price * (beat.discount / 100))).toFixed(2) : beat.price.toFixed(2);
              const isDeleting = deletingId === beat.id;
              
              return (
                <div 
                  className={`history-row ${isDeleting ? 'deleting' : 'animate-slide-up'}`}
                  key={beat.id}
                  style={{ animationDelay: isDeleting ? '0s' : `${index * 0.05}s` }}
                  onClick={() => !isDeleting && playLocalBeat(beat)}
                >
                  {/* 1. Portada y Play */}
                  <div className="h-cover-wrapper">
                    <img src={beat.cover_url || 'https://via.placeholder.com/60'} alt={beat.title} />
                    <div className={`h-play-overlay ${isThisPlaying ? 'playing' : ''}`}>
                      <div className="play-circle">
                        {isThisPlaying && !audioRef.current?.paused ? (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                        ) : (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 2. Info (Título, Dueño, BPM y Fecha) */}
                  <div className="h-info">
                    <div className="h-title">
                      <span 
                        className="h-title-text" 
                        onClick={(e) => { e.stopPropagation(); onGoToDetail(beat); }}
                      >
                        {beat.title}
                      </span>
                    </div>
                    <div className="h-meta">
                      <div className="h-meta-left">
                        {/* Nombre del dueño (Mismo color que el resto) y BPM */}
                        <span>{beat.username}</span>
                        <span className="dot">•</span>
                        <span>{beat.bpm} BPM</span>
                      </div>
                      {/* Fecha y hora a la derecha */}
                      <div className="h-meta-right">
                        <span>{formatDate(beat.played_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* 3. WAVEFORM VERTICAL FLUIDO */}
                  <div className="h-waveform">
                    <div 
                      className="h-waveform-fill" 
                      style={{ width: isThisPlaying ? `${progress}%` : '0%' }}
                    ></div>
                  </div>

                  {/* 4. Acciones (Precio y Botón Borrar X) */}
                  <div className="h-actions">
                    <button 
                      className="h-price-btn" 
                      onClick={(e) => { e.stopPropagation(); onGoToDetail(beat); }}
                    >
                      ${finalPrice}
                    </button>
                    <button 
                      className="h-delete-btn"
                      title="Borrar del historial"
                      onClick={(e) => { 
                        e.stopPropagation(); 
                        openModal('delete-one', beat.id); 
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                      </svg>
                    </button>
                  </div>

                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default History;