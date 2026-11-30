import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom'; // <-- IMPORTANTE
import { supabase } from './supabaseClient';
import './UserProfile.css';

// --- ICONOS SVG DE REDES SOCIALES ---
const SocialIcons = {
  youtube: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>,
  instagram: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z"/></svg>,
  tiktok: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>,
  spotify: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>,
  soundcloud: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M1.175 12.225c-.051 0-.094.046-.101.1l-.233 2.154.233 2.105c.007.058.05.098.101.098.05 0 .09-.04.099-.098l.255-2.105-.27-2.154c0-.057-.045-.1-.09-.1m-.899.828c-.06 0-.09.046-.1.1l-.195 1.33.195 1.275c.01.058.04.098.1.098.05 0 .09-.04.1-.098l.225-1.275-.225-1.33c-.01-.054-.05-.1-.1-.1m-1.025 1.035c-.046 0-.08.037-.08.083l-.15.577.15.563c0 .046.034.083.08.083.042 0 .076-.037.085-.083l.17-.563-.17-.577c-.01-.046-.043-.083-.085-.083m15.38-4.12c-1.92 0-3.48 1.56-3.48 3.48v.6c-.3-.15-.63-.24-.99-.24-1.02 0-1.86.72-2.04 1.68-.18-.06-.36-.12-.57-.12-1.08 0-1.95.87-1.95 1.95v1.95h9.03c2.1 0 3.81-1.71 3.81-3.81s-1.71-3.81-3.81-3.81z"/></svg>
};

export default function UserProfile({ onBack, onPlay, isPlaying, currentBeatId, onGoToDetail, onGoToMessages }) {
  const { id: userId } = useParams(); // <-- LEEMOS EL ID DE LA URL

  const [profile, setProfile] = useState(null);
  const [beats, setBeats] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [currentUser, setCurrentUser] = useState(null);
  const [startingChat, setStartingChat] = useState(false); 

  const [activeTab, setActiveTab] = useState('recientes');
  const [showMenu, setShowMenu] = useState(false);
  const [showUnfollowModal, setShowUnfollowModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('');

  // --- NUEVOS ESTADOS PARA COMPARTIR ---
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);

  const [alertModal, setAlertModal] = useState({ show: false, message: '', type: 'success' });

  const showAlert = (message, type = 'success') => {
    setAlertModal({ show: true, message, type });
  };

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUser(user);

      // Buscamos al usuario por el ID de la URL
      const { data: profileData } = await supabase.from('profiles').select('*').eq('id', userId).single();
      if (profileData) setProfile(profileData);

      const { data: beatsData } = await supabase
        .from('beats')
        .select('*')
        .eq('producer_id', userId)
        .eq('status', 'approved');
      
      if (beatsData) {
        setBeats(beatsData.map(b => ({ ...b, producer_name: profileData?.username || 'Productor' })));
      }

      const { count: followers } = await supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', userId);
      setFollowersCount(followers || 0);

      const { count: following } = await supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId);
      setFollowingCount(following || 0);

      if (user && user.id !== userId) {
        const { data: followData } = await supabase.from('follows').select('*').eq('follower_id', user.id).eq('following_id', userId).single();
        if (followData) setIsFollowing(true);
      }
      setLoading(false);
    };

    if (userId) fetchData();
  }, [userId]);

  const sortedBeats = useMemo(() => {
    let sorted = [...beats];
    if (activeTab === 'recientes') {
      sorted.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    } else if (activeTab === 'populares') {
      sorted.sort((a, b) => (Number(b.plays) || 0) - (Number(a.plays) || 0));
    } else if (activeTab === 'precio_mayor') {
      sorted.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (activeTab === 'precio_menor') {
      sorted.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    }
    return sorted;
  }, [beats, activeTab]);

  const handleFollowClick = () => {
    if (!currentUser) {
      showAlert("Debes iniciar sesión para seguir a este usuario.", "error");
      return;
    }
    if (currentUser.id === userId) return;
    if (isFollowing) setShowUnfollowModal(true);
    else executeFollow();
  };

  const executeFollow = async () => {
    setIsFollowing(true);
    setFollowersCount(prev => prev + 1);
    
    try {
      await supabase.from('follows').insert({ follower_id: currentUser.id, following_id: userId });
      
      const followerName = currentUser.user_metadata?.username || 'Un usuario';
      const followerAvatar = currentUser.user_metadata?.avatar_url || null;
      
      await supabase.from('notifications').insert({
        user_id: userId, 
        type: 'follow',
        content: `${followerName} ha empezado a seguirte.`,
        image_url: followerAvatar,
        link_id: currentUser.id,
        is_read: false
      });

      showAlert(`Ahora sigues a ${profile.username}`, 'success');
    } catch (error) {
      console.error("Error al seguir al usuario:", error);
      showAlert("Hubo un error al intentar seguir a este usuario.", "error");
      setIsFollowing(false);
      setFollowersCount(prev => prev - 1);
    }
  };  

  const executeUnfollow = async () => {
    setShowUnfollowModal(false);
    setIsFollowing(false);
    setFollowersCount(prev => prev - 1);
    await supabase.from('follows').delete().eq('follower_id', currentUser.id).eq('following_id', userId);
    showAlert(`Has dejado de seguir a ${profile.username}`, 'success');
  };

  const handleStartChat = async () => {
    if (!currentUser) {
      showAlert("Debes iniciar sesión para enviar un mensaje.", "error");
      return;
    }
    if (currentUser.id === userId) {
      showAlert("No puedes enviarte mensajes a ti mismo.", "error");
      return;
    }

    setStartingChat(true);
    try {
      const { data: existingChat } = await supabase
        .from('conversations')
        .select('id')
        .or(`and(user1_id.eq.${currentUser.id},user2_id.eq.${userId}),and(user1_id.eq.${userId},user2_id.eq.${currentUser.id})`)
        .maybeSingle();

      if (existingChat) {
        onGoToMessages();
      } else {
        const { error } = await supabase.from('conversations').insert({
          user1_id: currentUser.id,
          user2_id: userId,
          status: 'pending'
        });
        
        if (error) throw error;
        onGoToMessages();
      }
    } catch (error) {
      console.error("Error al iniciar chat:", error);
      showAlert("Hubo un error al iniciar el chat.", "error");
    } finally {
      setStartingChat(false);
    }
  };

  const handleReportSubmit = async () => {
    if (!reportReason) {
      showAlert("Por favor, selecciona un motivo.", "error");
      return;
    }
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: currentUser.id,
        reported_user_id: userId,
        reason: reportReason,
        status: 'pending'
      });

      if (error) throw error;

      setShowReportModal(false);
      setReportReason('');
      showAlert("Reporte enviado. Moderación lo revisará.", "success");
    } catch (err) {
      console.error(err);
      showAlert("Error al enviar el reporte.", "error");
    }
  };

  // --- FUNCIÓN PARA COPIAR EL ENLACE ---
  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000); 
  };

  if (loading) return <div className="sc-loader"><div className="spinner"></div></div>;
  if (!profile) return <div className="sc-error">Usuario no encontrado.</div>;

  return (
    <div className="sc-profile-page animate-fade-in">
      
      <div 
        className="sc-banner" 
        style={{ backgroundImage: profile.banner_url ? `url(${profile.banner_url})` : 'linear-gradient(135deg, #18181b, #3b0764)' }}
      >
        <button className="sc-back-btn" onClick={onBack}>← Volver</button>
      </div>

      <div className="sc-main-container">
        
        <div className="sc-header-layout">
          
          <div className="sc-left-column">
            <div className="sc-avatar-wrapper animate-pop-in">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.username} className="sc-avatar" />
              ) : (
                <div className="sc-avatar-placeholder">{profile.username?.charAt(0).toUpperCase()}</div>
              )}
            </div>

            <div className="sc-title-area">
              <h1 className="sc-username">{profile.username}</h1>
              
              <div className="sc-action-buttons">
                <button className={`sc-follow-btn ${isFollowing ? 'following' : ''}`} onClick={handleFollowClick} disabled={currentUser?.id === userId}>
                  {currentUser?.id === userId ? 'Tu Perfil' : (isFollowing ? 'Siguiendo' : 'Seguir')}
                </button>
                
                {currentUser?.id !== userId && (
                  <button 
                    className="sc-message-btn" 
                    onClick={handleStartChat}
                    disabled={startingChat}
                  >
                    {startingChat ? (
                      'Iniciando...'
                    ) : (
                      <>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{marginRight: '8px'}}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                        Mensaje
                      </>
                    )}
                  </button>
                )}

                {/* BOTÓN DE COMPARTIR AÑADIDO AQUÍ */}
                <button 
                  type="button" 
                  className="sc-icon-btn" 
                  onClick={() => setShowShareModal(true)}
                  title="Compartir Perfil"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                </button>

                <div className="sc-menu-container">
                  <button type="button" className="sc-icon-btn" onClick={() => setShowMenu(true)}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="1"></circle><circle cx="19" cy="12" r="1"></circle><circle cx="5" cy="12" r="1"></circle></svg>
                  </button>
                  
                  {showMenu && (
                    <>
                      <div className="sc-menu-backdrop" onClick={() => setShowMenu(false)}></div>
                      <div className="sc-dropdown-menu animate-pop-in">
                        <button type="button" onClick={() => { setShowMenu(false); setShowReportModal(true); }}>Reportar Usuario</button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="sc-right-column">
            <div className="sc-stats-row">
              <div className="sc-stat"><span>{followersCount}</span> Seguidores</div>
              <div className="sc-stat"><span>{followingCount}</span> Siguiendo</div>
              <div className="sc-stat"><span>{beats.length}</span> Pistas</div>
            </div>

            <p className="sc-bio">
              {profile.description || "aún no ha escrito una descripción."}
            </p>

            <div className="sc-socials">
              {profile.youtube_url && <a href={profile.youtube_url} target="_blank" rel="noreferrer" className="sc-social-icon yt" title="YouTube">{SocialIcons.youtube}</a>}
              {profile.instagram_url && <a href={profile.instagram_url} target="_blank" rel="noreferrer" className="sc-social-icon ig" title="Instagram">{SocialIcons.instagram}</a>}
              {profile.tiktok_url && <a href={profile.tiktok_url} target="_blank" rel="noreferrer" className="sc-social-icon tk" title="TikTok">{SocialIcons.tiktok}</a>}
              {profile.spotify_url && <a href={profile.spotify_url} target="_blank" rel="noreferrer" className="sc-social-icon sp" title="Spotify">{SocialIcons.spotify}</a>}
              {profile.soundcloud_url && <a href={profile.soundcloud_url} target="_blank" rel="noreferrer" className="sc-social-icon sc" title="SoundCloud">{SocialIcons.soundcloud}</a>}
            </div>
          </div>
        </div>

        <div className="sc-tabs">
          <button className={`sc-tab ${activeTab === 'recientes' ? 'active' : ''}`} onClick={() => setActiveTab('recientes')}>Recientes</button>
          <button className={`sc-tab ${activeTab === 'populares' ? 'active' : ''}`} onClick={() => setActiveTab('populares')}>Populares</button>
          <button className={`sc-tab ${activeTab === 'precio_mayor' ? 'active' : ''}`} onClick={() => setActiveTab('precio_mayor')}>Precio: Mayor a Menor</button>
          <button className={`sc-tab ${activeTab === 'precio_menor' ? 'active' : ''}`} onClick={() => setActiveTab('precio_menor')}>Precio: Menor a Mayor</button>
        </div>

        <div className="sc-content">
          {sortedBeats.length > 0 ? (
            <div className="sc-beat-grid">
              {sortedBeats.map((beat, index) => {
                const priceCB = (Number(beat.price) * 10).toFixed(0);
                
                return (
                  <div className="sc-beat-card animate-slide-up" key={beat.id} style={{ animationDelay: `${index * 0.05}s` }}>
                    
                    <div className="sc-beat-cover" onClick={() => onPlay(beat)}>
                      <img src={beat.cover_url || 'https://via.placeholder.com/300'} alt={beat.title} />
                      <div className={`sc-play-overlay ${currentBeatId === beat.id && isPlaying ? 'playing' : ''}`}>
                        {currentBeatId === beat.id && isPlaying ? (
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="white"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                        ) : (
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>
                        )}
                      </div>
                    </div>

                    <div className="sc-beat-details">
                      <h3 className="sc-beat-title" onClick={() => onGoToDetail(beat)}>{beat.title}</h3>
                      <p className="sc-beat-producer">{profile.username}</p>
                      
                      <div className="sc-beat-meta-row">
                        <div className="sc-price-box">
                          <span className="sc-price-usd">${beat.price} USD</span>
                          <span className="sc-price-cb">{priceCB} CB</span>
                        </div>
                        <div className="sc-bpm-box">
                          {beat.bpm} BPM
                        </div>
                      </div>

                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="sc-no-beats">
              <h3>No hay pistas todavía.</h3>
            </div>
          )}
        </div>
      </div>

      {/* MODAL PARA COMPARTIR EL PERFIL */}
      {showShareModal && (
        <div className="custom-modal-overlay animate-fade-in" style={{ zIndex: 9999 }}>
          <div className="custom-modal-content animate-pop-in" style={{ maxWidth: '450px', width: '100%' }}>
            <h3 style={{ marginTop: 0, marginBottom: '15px' }}>Compartir Perfil</h3>
            <p style={{ color: '#a1a1aa', marginBottom: '15px', fontSize: '14px' }}>
              Copia el enlace para compartir el perfil de <strong>@{profile.username}</strong>.
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input 
                type="text" 
                readOnly 
                value={window.location.href} 
                style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid #333', background: '#121212', color: '#fff', fontSize: '14px', outline: 'none' }} 
              />
              <button 
                onClick={handleCopyLink}
                style={{ 
                  background: copied ? '#00e676' : '#2563eb', 
                  color: 'white', 
                  border: 'none', 
                  padding: '0 20px', 
                  borderRadius: '8px', 
                  fontWeight: 'bold', 
                  cursor: 'pointer',
                  transition: 'background 0.3s'
                }}
              >
                {copied ? '✓ Copiado' : 'Copiar'}
              </button>
            </div>
            <div className="modal-actions" style={{ marginTop: '20px' }}>
              <button className="btn-modal-cancel" onClick={() => { setShowShareModal(false); setCopied(false); }}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODALES */}
      {showUnfollowModal && (
        <div className="custom-modal-overlay animate-fade-in">
          <div className="custom-modal-content animate-pop-in">
            <h3>¿Dejar de seguir?</h3>
            <p>Estás a punto de dejar de seguir a <strong>@{profile.username}</strong>.</p>
            <div className="modal-actions">
              <button className="btn-modal-cancel" onClick={() => setShowUnfollowModal(false)}>Cancelar</button>
              <button className="btn-modal-confirm" onClick={executeUnfollow}>Sí, dejar de seguir</button>
            </div>
          </div>
        </div>
      )}

      {showReportModal && (
        <div className="custom-modal-overlay animate-fade-in">
          <div className="report-modal-content animate-slide-up">
            <div className="report-modal-header">
              <h3>Reportar Usuario</h3>
              <button className="close-modal-btn" onClick={() => setShowReportModal(false)}>✕</button>
            </div>
            
            <div className="report-options-list">
              {['Acoso y ciberacoso', 'Contenido violento o repulsivo', 'Discurso de odio o violencia', 'Infracción de derechos de autor', 'Contenido comercial no deseado o spam', 'Otro'].map((reason) => (
                <label key={reason} className={`report-option ${reportReason === reason ? 'selected' : ''}`}>
                  <span className="report-option-text">{reason}</span>
                  <input type="radio" name="reportReason" value={reason} checked={reportReason === reason} onChange={(e) => setReportReason(e.target.value)} />
                  <span className="custom-radio"></span>
                </label>
              ))}
            </div>

            <div className="report-modal-footer">
              <button className="btn-continue-report" onClick={handleReportSubmit} disabled={!reportReason}>Continuar</button>
            </div>
          </div>
        </div>
      )}

      {alertModal.show && (
        <div className="custom-modal-overlay animate-fade-in" style={{ zIndex: 10000 }}>
          <div className="custom-alert-box animate-pop-in">
            <div className={`alert-icon ${alertModal.type}`}>
              {alertModal.type === 'success' ? '' : ''}
            </div>
            <p className="alert-message">{alertModal.message}</p>
            <button className="btn-alert-accept" onClick={() => setAlertModal({ show: false, message: '', type: 'success' })}>
              Aceptar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}