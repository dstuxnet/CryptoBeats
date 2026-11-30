import React, { useState, useEffect, useRef, memo, useCallback } from 'react';
import { supabase } from './supabaseClient';

// --- LOGO (MEMOIZADO) ---
const Logo = memo(({ height = 40 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 600 150"
    height={height}
    style={{ display: 'block', width: 'auto', cursor: 'pointer' }}
    role="img"
    aria-label="CryptoBeats"
  >
    <defs>
      <linearGradient id="cbTextGrad" gradientUnits="userSpaceOnUse" x1="0" y1="50" x2="500" y2="100">
        <stop offset="0" stopColor="#00E5FF" />
        <stop offset="1" stopColor="#A855F7" />
      </linearGradient>
    </defs>
    <text
      x="10"
      y="110"
      fontFamily="Inter, 'Segoe UI', Helvetica, Arial, sans-serif"
      fontSize="96"
      fontWeight="800"
      letterSpacing="-2"
    >
      <tspan fill="#FFFFFF">Crypto</tspan>
      <tspan fill="url(#cbTextGrad)">Beats</tspan>
    </text>
  </svg>
));

// --- ICONO CB (MEMOIZADO Y SIN FILTRO SVG PESADO) ---
const CBIcon = memo(({ size = 46 }) => (
  <svg
    className="cb-icon-svg"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 200 200"
    width={size}
    height={size}
    style={{ 
      display: 'block', 
      background: 'transparent', 
      overflow: 'visible',
      filter: 'drop-shadow(0 0 10px rgba(168, 85, 247, 0.6))' 
    }}
  >
    <defs>
      <linearGradient id="cbStrokeGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#a855f7" />
        <stop offset="100%" stopColor="#ffffff" stopOpacity="0.9" />
      </linearGradient>
    </defs>

    <polygon
      points="100,15 168,55 168,145 100,185 32,145 32,55"
      fill="transparent"
      stroke="url(#cbStrokeGrad)"
      strokeWidth="8"
      strokeLinejoin="round"
    />

    <polygon
      points="100,35 153,65 153,135 100,165 47,135 47,65"
      fill="transparent"
      stroke="#a855f7"
      strokeWidth="2"
      opacity="0.5"
      strokeLinejoin="round"
    />

    <text
      x="100"
      y="122"
      textAnchor="middle"
      fontFamily="'Inter', 'Helvetica Neue', Helvetica, Arial, sans-serif"
      fontSize="56"
      fontWeight="800"
      fill="#ffffff"
      letterSpacing="2"
    >
      CB
    </text>

    <circle cx="85" cy="148" r="3.5" fill="#a855f7" />
    <circle cx="100" cy="148" r="3.5" fill="#a855f7" />
    <circle cx="115" cy="148" r="3.5" fill="#a855f7" />
  </svg>
));

// --- COMPONENTE NAVBAR (MEMOIZADO Y OPTIMIZADO) ---
const Navbar = ({
  onOpenAuth,
  session,
  onLogout,
  onStartSelling,
  onGoToMyBeats,
  isAdmin,
  onGoToModeration,
  onGoHome,
  onGoToPanel,
  onSearch,
  currentPage,
  onGoToFavorites, 
  onGoToHistory,
  onGoToMessages,
  onGoToCB,
  onGoToEditProfile, 
  onGoToExplore, 
  cartCount = 0, 
  onGoToCart,    
  userPlan = 'basico',
  externalSearchQuery = '',
  onGoToPlan,
  onGoToUser, 
  onGoToBeat, 
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // --- ESTADOS DE BÚSQUEDA ---
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState('beats'); 
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState([]);
  const searchRef = useRef(null);

  // --- ESTADOS DE NOTIFICACIONES ---
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedSystemNotif, setSelectedSystemNotif] = useState(null); 
  const notifRef = useRef(null);

  const [avatarUrl, setAvatarUrl] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef(null);

  const trendingSearches = ['detones', 'griselda type beat', 'melodic drill', 'gospel', 'trap'];

  // --- SINCRONIZAR EL BUSCADOR CON LA BÚSQUEDA EXTERNA ---
  useEffect(() => {
    if (externalSearchQuery) {
      setSearchQuery(externalSearchQuery);
    }
  }, [externalSearchQuery]);

  useEffect(() => {
    if (session?.user?.user_metadata?.avatar_url) {
      setAvatarUrl(session.user.user_metadata.avatar_url);
    } else {
      setAvatarUrl(null);
    }
  }, [session]);

  // --- CARGAR Y SUSCRIBIRSE A NOTIFICACIONES (PERSONALES Y GLOBALES) ---
  useEffect(() => {
    if (!session?.user?.id) return;

    const fetchNotifications = async () => {
      // 1. Notificaciones personales (mensajes, follows, etc.)
      const { data: personalData } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      // 2. Beats anunciados globalmente (SIN JOIN PARA EVITAR ERRORES)
      const { data: beatsData, error: beatsError } = await supabase
        .from('beats')
        .select('*')
        .eq('is_announced', true)
        .eq('status', 'approved')
        .order('created_at', { ascending: false });

      if (beatsError) {
        console.error("Error al cargar beats anunciados (Revisa RLS):", beatsError);
      }

      let mappedBeats = [];
      if (beatsData && beatsData.length > 0) {
        // Buscamos los usernames de los productores por separado
        const producerIds = [...new Set(beatsData.map(b => b.producer_id))];
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, username')
          .in('id', producerIds);

        const readBeats = JSON.parse(localStorage.getItem('read_beat_announcements') || '[]');

        mappedBeats = beatsData.map(beat => {
          const profile = profilesData?.find(p => p.id === beat.producer_id);
          const username = profile ? profile.username : 'Un productor';
          
          return {
            id: `beat-${beat.id}`,
            title: '¡Nuevo Beat en CryptoBeats!',
            content: `El productor ${username} ha lanzado un nuevo beat: ${beat.title}`,
            image_url: beat.cover_url,
            type: 'beat_announcement',
            created_at: beat.created_at,
            is_read: readBeats.includes(`beat-${beat.id}`),
            beat_data: beat 
          };
        });
      }

      // Unimos ambas listas y APLICAMOS EL NUEVO ORDENAMIENTO
      const allNotifs = [...(personalData || []), ...mappedBeats].sort((a, b) => {
        if (a.type === 'beat_announcement' && b.type !== 'beat_announcement') return -1;
        if (a.type !== 'beat_announcement' && b.type === 'beat_announcement') return 1;
        return new Date(b.created_at) - new Date(a.created_at);
      });

      setNotifications(allNotifs);
    };
    
    fetchNotifications();

    // Suscripción en tiempo real
    const channel = supabase.channel('realtime_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${session.user.id}` }, payload => {
        setNotifications(prev => {
           const index = prev.findIndex(n => n.type !== 'beat_announcement');
           if (index === -1) return [...prev, payload.new]; 
           const newArr = [...prev];
           newArr.splice(index, 0, payload.new);
           return newArr;
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'beats' }, async payload => {
        if (payload.new.is_announced && !payload.old.is_announced && payload.new.status === 'approved') {
            const { data: profile } = await supabase.from('profiles').select('username').eq('id', payload.new.producer_id).single();
            const username = profile?.username || 'Un productor';

            const newNotif = {
                id: `beat-${payload.new.id}`,
                title: '¡Nuevo Beat en CryptoBeats!',
                content: `El productor ${username} ha lanzado un nuevo beat: ${payload.new.title}`,
                image_url: payload.new.cover_url,
                type: 'beat_announcement',
                created_at: new Date().toISOString(),
                is_read: false,
                beat_data: payload.new
            };
            setNotifications(prev => [newNotif, ...prev]);
        }
      })
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [session]);

  // --- CARGAR BÚSQUEDAS RECIENTES DE SUPABASE ---
  useEffect(() => {
    const fetchRecentSearches = async () => {
      if (!session?.user?.id) return;
      
      const { data } = await supabase
        .from('search_history')
        .select('query')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(5); 
      
      if (data) {
        const uniqueSearches = [...new Set(data.map(item => item.query))];
        setRecentSearches(uniqueSearches);
      }
    };
    fetchRecentSearches();
  }, [session, currentPage]);

  // Cerrar menús al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setIsSearchFocused(false);
        setTypeDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getInitial = useCallback(() => {
    if (session?.user?.user_metadata?.username) {
      return session.user.user_metadata.username.charAt(0).toUpperCase();
    }
    if (session?.user?.email) {
      return session.user.email.charAt(0).toUpperCase();
    }
    return 'U';
  }, [session]);

  const getAvatarGradient = () => {
    const plan = userPlan?.toLowerCase() || 'basico';
    let color = '#71717a'; 
    if (plan === 'inicial') color = '#A855F7'; 
    if (plan === 'premium') color = '#00E5FF'; 
    if (plan === 'ultimate' || plan === 'ultime') color = '#F59E0B'; 
    return `linear-gradient(225deg, ${color} 0%, rgba(39, 39, 42, 0.2) 60%, #3f3f46 100%)`;
  };

  const handleAvatarUpload = async (event) => {
    try {
      const file = event.target.files?.[0];
      if (!file || !session?.user?.id) return;

      if (!file.type.startsWith('image/')) return alert('Por favor selecciona un archivo de imagen.');
      if (file.size > 5 * 1024 * 1024) return alert('La imagen no debe superar los 5 MB.');

      setUploadingAvatar(true);
      const fileExt = file.name.split('.').pop();
      const filePath = `${session.user.id}/avatar-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true, contentType: file.type });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const publicUrl = urlData.publicUrl;

      await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });
      await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', session.user.id);

      setAvatarUrl(publicUrl);
    } catch (err) {
      console.error('Error subiendo avatar:', err);
      alert('Error al subir la foto de perfil: ' + (err.message || 'desconocido'));
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSearchSubmit = useCallback(async (e, termOverride = null) => {
    if (e) e.preventDefault();
    
    const queryToSearch = termOverride || searchQuery;
    if (!queryToSearch.trim()) return;

    if (session?.user?.id) {
      await supabase.from('search_history').insert({
        user_id: session.user.id,
        query: queryToSearch.trim(),
        type: searchType
      });
      setRecentSearches(prev => [queryToSearch.trim(), ...prev.filter(q => q !== queryToSearch.trim())].slice(0, 5));
    }

    onSearch(queryToSearch.trim(), searchType);
    setIsSearchFocused(false);
  }, [searchQuery, searchType, session, onSearch]);

  const handleClearHistory = useCallback(async (e) => {
    e.stopPropagation();
    if (!session?.user?.id) return;
    
    await supabase.from('search_history').delete().eq('user_id', session.user.id);
    setRecentSearches([]);
  }, [session]);

  const handleProtectedRoute = useCallback((callback) => {
    if (session) {
      callback();
    } else {
      onOpenAuth(false);
    }
  }, [session, onOpenAuth]);

  // --- LÓGICA DE NOTIFICACIONES ---
  const handleOpenNotifications = async () => {
    setShowNotifications(!showNotifications);
    
    if (!showNotifications) {
      if (notifications.some(n => !n.is_read && !n.id.startsWith('beat-'))) {
        await supabase.from('notifications').update({ is_read: true }).eq('user_id', session.user.id).eq('is_read', false);
      }
      
      const beatNotifIds = notifications.filter(n => n.id.startsWith('beat-')).map(n => n.id);
      if (beatNotifIds.length > 0) {
        const readBeats = JSON.parse(localStorage.getItem('read_beat_announcements') || '[]');
        const newReadBeats = [...new Set([...readBeats, ...beatNotifIds])];
        localStorage.setItem('read_beat_announcements', JSON.stringify(newReadBeats));
      }

      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    }
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <nav className="navbar">
      {/* 1. LOGO */}
      <div onClick={onGoHome} title="Ir al inicio" className="nav-brand">
        <Logo height={38} />
      </div>

      {/* 2. SECCIONES */}
      <div className="nav-links">
        <span
          className={`nav-link ${currentPage === 'panel' ? 'active' : ''}`}
          onClick={() => handleProtectedRoute(onGoToPanel)}
        >
          Panel
        </span>
        <span
          className={`nav-link ${currentPage === 'mybeats' ? 'active' : ''}`}
          onClick={() => handleProtectedRoute(onGoToMyBeats)}
        >
          Mis Beats
        </span>
        {isAdmin && (
          <span
            className={`nav-link ${currentPage === 'moderation' ? 'active' : ''}`}
            onClick={onGoToModeration}
            style={{ color: '#ef4444' }}
          >
            Moderación
          </span>
        )}
      </div>

      {/* 3. BARRA DE BÚSQUEDA AVANZADA */}
      <div className="nav-search-container" ref={searchRef} style={{ position: 'relative' }}>
        <form 
          onSubmit={handleSearchSubmit} 
          className="nav-search-form" 
          style={{ display: 'flex', background: '#121212', borderRadius: '8px', border: '1px solid #27272a', padding: '2px', width: '100%', alignItems: 'center' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a1a1aa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: '10px', flexShrink: 0 }}>
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          
          <input
            type="text"
            placeholder={searchType === 'beats' ? 'Buscar beats...' : 'Buscar usuarios...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            style={{ flex: 1, background: 'transparent', border: 'none', color: 'white', padding: '10px', outline: 'none' }}
          />

          {/* SELECTOR DE TIPO (BEATS / USUARIOS) */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', borderLeft: '1px solid #27272a', paddingLeft: '5px' }}>
            <button 
              type="button"
              onClick={() => setTypeDropdownOpen(!typeDropdownOpen)}
              style={{ 
                background: 'transparent', border: 'none', color: 'white', cursor: 'pointer', 
                fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', 
                gap: '6px', padding: '8px 12px' 
              }}
            >
              {searchType === 'beats' ? 'Beats' : 'Usuarios'}
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </button>
            
            {typeDropdownOpen && (
              <div style={{ 
                position: 'absolute', top: '35px', right: '0', background: '#1e1e1e', 
                border: '1px solid #333', borderRadius: '8px', padding: '5px', 
                width: '130px', zIndex: 1000, boxShadow: '0 4px 15px rgba(0,0,0,0.5)' 
              }}>
                <button 
                  type="button" 
                  onClick={() => { setSearchType('beats'); setTypeDropdownOpen(false); }} 
                  style={{ 
                    display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', 
                    background: searchType === 'beats' ? '#27272a' : 'transparent', 
                    color: searchType === 'beats' ? '#fff' : '#d4d4d8', 
                    border: 'none', cursor: 'pointer', borderRadius: '4px',
                    transition: 'all 0.2s ease',
                    transform: searchType === 'beats' ? 'none' : 'translateX(0)'
                  }}
                  onMouseEnter={(e) => {
                    if (searchType !== 'beats') {
                      e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
                      e.currentTarget.style.transform = 'translateX(5px)';
                      e.currentTarget.style.color = '#A855F7';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (searchType !== 'beats') {
                      e.currentTarget.style.background = 'transparent';
                      e.currentTarget.style.transform = 'translateX(0)';
                      e.currentTarget.style.color = '#d4d4d8';
                    }
                  }}
                >
                  Beats
                </button>
                
                <button 
                  type="button" 
                  onClick={() => { setSearchType('users'); setTypeDropdownOpen(false); }} 
                  style={{ 
                    display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', 
                    background: searchType === 'users' ? '#27272a' : 'transparent', 
                    color: searchType === 'users' ? '#fff' : '#d4d4d8', 
                    border: 'none', cursor: 'pointer', borderRadius: '4px',
                    transition: 'all 0.2s ease',
                    transform: searchType === 'users' ? 'none' : 'translateX(0)'
                  }}
                  onMouseEnter={(e) => {
                    if (searchType !== 'users') {
                      e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
                      e.currentTarget.style.transform = 'translateX(5px)';
                      e.currentTarget.style.color = '#A855F7';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (searchType !== 'users') {
                      e.currentTarget.style.background = 'transparent';
                      e.currentTarget.style.transform = 'translateX(0)';
                      e.currentTarget.style.color = '#d4d4d8';
                    }
                  }}
                >
                  Usuarios
                </button>
              </div>
            )}
          </div>
        </form>

        {/* DROPDOWN DE SUGERENCIAS */}
        {isSearchFocused && (
          <div className="search-dropdown" style={{ 
            position: 'absolute', top: '50px', left: 0, width: '100%', background: '#1e1e1e', 
            border: '1px solid #333', borderRadius: '8px', zIndex: 1000, 
            boxShadow: '0 10px 25px rgba(0,0,0,0.5)', overflow: 'hidden' 
          }}>
            {recentSearches.length > 0 && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#a1a1aa' }}>Búsquedas recientes</span>
                  <button 
                    onClick={handleClearHistory} 
                    style={{ background: 'transparent', border: 'none', color: '#71717a', fontSize: '12px', cursor: 'pointer' }}
                    onMouseEnter={(e) => e.target.style.color = '#fff'}
                    onMouseLeave={(e) => e.target.style.color = '#71717a'}
                  >
                    Borrar historial
                  </button>
                </div>
                {recentSearches.map((term, idx) => (
                  <div 
                    key={`recent-${idx}`} 
                    onClick={() => handleSearchSubmit(null, term)} 
                    style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', cursor: 'pointer', alignItems: 'center' }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#27272a'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#d4d4d8', fontSize: '14px' }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                      {term}
                    </div>
                    <span style={{ color: '#71717a', fontSize: '16px' }}>×</span>
                  </div>
                ))}
                <hr style={{ borderColor: '#333', margin: '4px 0' }} />
              </>
            )}

            <div style={{ padding: '12px 16px', fontSize: '12px', fontWeight: 'bold', color: '#a1a1aa' }}>Tendencias en CryptoBeats</div>
            {trendingSearches.map((term, idx) => (
              <div 
                key={`trend-${idx}`} 
                onClick={() => handleSearchSubmit(null, term)} 
                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 16px', cursor: 'pointer', color: '#d4d4d8', fontSize: '14px' }}
                onMouseEnter={(e) => e.currentTarget.style.background = '#27272a'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>
                {term}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. ACCIONES DERECHA */}
      <div className="nav-actions">
        <button
          onClick={onGoToCB}
          title="Tienda CryptoBeats (CB)"
          className="cb-btn"
          style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', outline: 'none' }}
        >
          <CBIcon size={48} />
        </button>

        <button className="nav-sell-btn" onClick={onStartSelling}>
          Empezar a vender
        </button>

        <div className="nav-right" ref={dropdownRef}>
          {session && (
            <div className="nav-icons">
              
              {/* CARRITO */}
              <button className="icon-btn" title="Carrito" onClick={onGoToCart} style={{ position: 'relative' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
                {cartCount > 0 && (
                  <span style={{ position: 'absolute', top: '-5px', right: '-8px', background: '#ef4444', color: 'white', fontSize: '10px', fontWeight: 'bold', minWidth: '16px', height: '16px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px', boxShadow: '0 2px 4px rgba(0,0,0,0.3)' }}>
                    {cartCount}
                  </span>
                )}
              </button>
              
              {/* CAMPANA DE NOTIFICACIONES */}
              <div style={{ position: 'relative' }} ref={notifRef}>
                <button 
                  className="icon-btn" 
                  title="Notificaciones"
                  onClick={handleOpenNotifications}
                  style={{ position: 'relative' }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                  
                  {unreadCount > 0 && (
                    <span style={{ position: 'absolute', top: '2px', right: '2px', background: '#ef4444', width: '8px', height: '8px', borderRadius: '50%', boxShadow: '0 0 0 2px #121212' }}></span>
                  )}
                </button>

                {/* MENÚ DESPLEGABLE DE NOTIFICACIONES */}
                {showNotifications && (
                  <div style={{
                    position: 'absolute', top: '45px', right: '-10px', width: '320px',
                    background: '#1e1e1e', border: '1px solid #333', borderRadius: '12px',
                    boxShadow: '0 10px 30px rgba(0,0,0,0.6)', zIndex: 1000, overflow: 'hidden'
                  }}>
                    <div style={{ padding: '15px', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 'bold', fontSize: '14px' }}>Notificaciones</span>
                    </div>
                    
                    <div style={{ maxHeight: '350px', overflowY: 'auto' }}>
                      {notifications.length === 0 ? (
                        <div style={{ padding: '30px 15px', textAlign: 'center', color: '#71717a', fontSize: '13px' }}>
                          No tienes notificaciones aún.
                        </div>
                      ) : (
                        notifications.map(notif => (
                          <div 
                            key={notif.id} 
                            onClick={() => {
                              setShowNotifications(false);
                              if (notif.type === 'beat_announcement') {
                                setSelectedSystemNotif(notif);
                              } else if (notif.type === 'message') {
                                onGoToMessages();
                              } else if (notif.type === 'follow') {
                                if (notif.link_id && onGoToUser) {
                                  onGoToUser(notif.link_id);
                                }
                              } else {
                                onGoToPanel();
                              }
                            }}
                            style={{
                              padding: '12px 15px',
                              borderBottom: '1px solid #27272a',
                              cursor: 'pointer',
                              background: notif.is_read ? 'transparent' : 'rgba(168, 85, 247, 0.05)',
                              transition: 'background 0.2s',
                              display: 'flex',
                              gap: '12px',
                              alignItems: 'flex-start'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.background = '#27272a'}
                            onMouseLeave={(e) => e.currentTarget.style.background = notif.is_read ? 'transparent' : 'rgba(168, 85, 247, 0.05)'}
                          >
                            {notif.image_url ? (
                              <img 
                                src={notif.image_url} 
                                alt="Notificación" 
                                style={{ 
                                  width: '48px', 
                                  height: '48px', 
                                  objectFit: 'cover', 
                                  borderRadius: '8px',
                                  flexShrink: 0,
                                  border: '1px solid #3f3f46'
                                }} 
                              />
                            ) : (
                              <div style={{ 
                                marginTop: '2px', 
                                width: '32px', 
                                height: '32px',
                                borderRadius: '50%',
                                background: notif.type === 'message' ? 'rgba(0, 229, 255, 0.1)' : notif.type === 'like' ? 'rgba(239, 68, 68, 0.1)' : notif.type === 'purchase' ? 'rgba(0, 230, 118, 0.1)' : notif.type === 'follow' ? 'rgba(0, 230, 118, 0.1)' : 'rgba(168, 85, 247, 0.1)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: notif.type === 'message' ? '#00E5FF' : notif.type === 'like' ? '#ef4444' : notif.type === 'purchase' ? '#00e676' : notif.type === 'follow' ? '#00e676' : '#a855f7',
                                flexShrink: 0
                              }}>
                                {notif.type === 'message' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>}
                                {notif.type === 'like' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>}
                                {notif.type === 'purchase' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>}
                                {notif.type === 'follow' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>}
                                {notif.type === 'system' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>}
                                {notif.type === 'beat_announcement' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>}
                              </div>
                            )}

                            <div style={{ flex: 1 }}>
                              <p style={{ margin: 0, fontSize: '13px', color: notif.is_read ? '#a1a1aa' : '#fff', lineHeight: '1.4' }}>{notif.content}</p>
                              <span style={{ fontSize: '11px', color: '#71717a', marginTop: '4px', display: 'block' }}>
                                {new Date(notif.created_at).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {session ? (
            <div className="user-menu-container">
              <input type="file" accept="image/*" ref={fileInputRef} onChange={handleAvatarUpload} style={{ display: 'none' }} />

              <div
                onClick={() => setDropdownOpen(!dropdownOpen)}
                style={{
                  padding: '2px', borderRadius: '50%', background: getAvatarGradient(), 
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', 
                  transition: 'transform 0.2s ease',
                  outline: 'none',
                  WebkitTapHighlightColor: 'transparent',
                }}
                onMouseEnter={(e) => { 
                  e.currentTarget.style.transform = 'scale(1.05)'; 
                  e.currentTarget.style.boxShadow = 'none'; 
                  e.currentTarget.style.outline = 'none';
                }}
                onMouseLeave={(e) => { 
                  e.currentTarget.style.transform = 'scale(1)'; 
                }}
              >
                <button
                  className="avatar-btn"
                  style={{ 
                    overflow: 'hidden', padding: 0, width: '40px', height: '40px',
                    border: '2px solid #121212', borderRadius: '50%', display: 'flex',
                    alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: '700', fontSize: '16px', 
                    outline: 'none', boxShadow: 'none'
                  }}
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    getInitial()
                  )}
                </button>
              </div>

              {dropdownOpen && (
                <div className="dropdown-menu">
                  
                  <div className="dropdown-user-info" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', padding: '16px', gap: '12px', boxSizing: 'border-box', borderBottom: '1px solid #333' }}>
                    <div
                      onClick={() => !uploadingAvatar && fileInputRef.current?.click()}
                      title="Haz clic para cambiar tu foto de perfil"
                      style={{
                        width: '64px', height: '64px', borderRadius: '50%', background: getAvatarGradient(), 
                        padding: '2px', cursor: uploadingAvatar ? 'wait' : 'pointer', flexShrink: 0,
                        opacity: uploadingAvatar ? 0.6 : 1, transition: 'opacity 0.2s, transform 0.1s',
                        outline: 'none',
                      }}
                      onMouseEnter={(e) => { if(!uploadingAvatar) e.currentTarget.style.transform = 'scale(1.05)'; }}
                      onMouseLeave={(e) => { if(!uploadingAvatar) e.currentTarget.style.transform = 'scale(1)'; }}
                    >
                      <div style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', border: '2px solid #121212', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: '700', fontSize: '24px', position: 'relative' }}>
                        {avatarUrl ? (
                          <img src={avatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          getInitial()
                        )}
                      </div>

                      {uploadingAvatar && (
                        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <div style={{ width: '20px', height: '20px', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' }}></div>
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', textAlign: 'left', flex: 1, minWidth: 0 }}>
                      <span style={{ fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%', display: 'block', color: 'white', fontSize: '16px', marginBottom: '4px' }}>
                        {session.user.user_metadata?.username || 'Usuario'}
                      </span>

                      <button
                        onClick={() => { setDropdownOpen(false); onGoToEditProfile(); }}
                        style={{ background: 'transparent', border: 'none', color: '#a1a1aa', fontSize: '13px', fontWeight: '600', cursor: 'pointer', padding: 0, textAlign: 'left', transition: 'color 0.2s, text-decoration 0.2s' }}
                        onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.textDecoration = 'underline'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.color = '#a1a1aa'; e.currentTarget.style.textDecoration = 'none'; }}
                      >
                        Perfil
                      </button>
                    </div>
                  </div>
                  
                  <button onClick={() => { setDropdownOpen(false); onGoToFavorites(); }}>Favoritos</button>
                  <button onClick={() => { setDropdownOpen(false); onGoToHistory(); }}>Historial</button>
                  <button onClick={() => { setDropdownOpen(false); onGoToMessages(); }}>Mensajes</button>
                  
                  <button onClick={() => { setDropdownOpen(false); onGoToPlan(); }}>Mi Plan</button>
                  
                  <button onClick={() => { setDropdownOpen(false); onGoToExplore(); }}>Explorar Beats</button>
                  <hr />
                  <button onClick={() => { setDropdownOpen(false); onLogout(); }} className="logout-btn">Cerrar Sesión</button>
                </div>
              )}
            </div>
          ) : (
            <div className="auth-buttons">
              <button className="btn-login" onClick={() => onOpenAuth(false)}>Iniciar Sesión</button>
              <button className="btn-register" onClick={() => onOpenAuth(true)}>Registrarse</button>
            </div>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODAL FLOTANTE PARA NOTIFICACIONES DEL SISTEMA (BEATS ANUNCIADOS) */}
      {/* ======================================================== */}
      {selectedSystemNotif && (
        <div 
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.8)', backdropFilter: 'blur(5px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3000,
            animation: 'fadeIn 0.2s ease-out'
          }}
          onClick={() => setSelectedSystemNotif(null)} 
        >
          <div 
            style={{
              background: '#18181b', border: '1px solid #27272a', borderRadius: '16px',
              width: '90%', maxWidth: '450px', overflow: 'hidden', position: 'relative',
              boxShadow: '0 20px 40px rgba(0,0,0,0.6)', animation: 'popIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
            onClick={(e) => e.stopPropagation()} 
          >
            <button 
              onClick={() => setSelectedSystemNotif(null)}
              style={{
                position: 'absolute', top: '15px', right: '15px', background: 'rgba(0,0,0,0.5)',
                border: 'none', color: 'white', width: '30px', height: '30px', borderRadius: '50%',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                zIndex: 10, fontSize: '18px', transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.8)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.5)'}
            >
              ×
            </button>

            {selectedSystemNotif.image_url && (
              <div style={{ width: '100%', height: '250px', overflow: 'hidden' }}>
                <img 
                  src={selectedSystemNotif.image_url} 
                  alt="Notificación" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                />
              </div>
            )}

            <div style={{ padding: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <div style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#A855F7', padding: '8px', borderRadius: '8px' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                </div>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800', color: 'white' }}>
                  {selectedSystemNotif.title || 'Aviso Importante'}
                </h2>
              </div>

              <p style={{ margin: 0, color: '#d4d4d8', fontSize: '15px', lineHeight: '1.6' }}>
                {selectedSystemNotif.content}
              </p>

              <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button 
                  onClick={() => setSelectedSystemNotif(null)}
                  style={{ background: '#27272a', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', transition: 'background 0.2s' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#3f3f46'}
                  onMouseLeave={(e) => e.currentTarget.style.background = '#27272a'}
                >
                  Cerrar
                </button>
                {selectedSystemNotif.beat_data && onGoToBeat && (
                  <button 
                    onClick={() => {
                        setSelectedSystemNotif(null);
                        onGoToBeat(selectedSystemNotif.beat_data); // FUNCIÓN PARA IR AL BEAT
                    }}
                    style={{ background: '#A855F7', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', transition: 'background 0.2s' }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#9333ea'}
                    onMouseLeave={(e) => e.currentTarget.style.background = '#A855F7'}
                  >
                    Ver Beat
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes popIn { 
          0% { opacity: 0; transform: scale(0.95) translateY(10px); } 
          100% { opacity: 1; transform: scale(1) translateY(0); } 
        }
      `}</style>
    </nav>
  );
};

export default memo(Navbar);