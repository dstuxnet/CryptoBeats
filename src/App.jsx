import { useState, useEffect, useRef } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'; 
import { supabase } from './supabaseClient';
import Navbar from './Navbar';
import Pricing from './pricing';
import MyBeats from './MyBeats';
import Moderation from './Moderation';
import BeatDetail from './BeatDetail';
import Favoritos from './Favoritos';
import CB from './CB';
import Beats from './beats';
import Carrito from './carrito';
import History from './History'; 
import SearchResults from './SearchResults'; 
import Plan from './plan'; 
import UserProfile from './UserProfile'; 
import EditProfile from './EditProfile'; 
import Messages from './Messages'; 
import Panel from './Panel'; 
import AuthModal from './AuthModal'; 
import TerminosServicios from './TerminosServicios'; 
import { filebase } from './filebaseClient';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import './App.css';

const HERO_IMAGES = [
  'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=2070&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?q=80&w=2070&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=2070&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=2070&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1516280440614-37939bbacd81?q=80&w=2070&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?q=80&w=2070&auto=format&fit=crop'
];

function App() {
  const navigate = useNavigate(); 
  const location = useLocation(); 

  const [session, setSession] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);

  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState('beats');

  const [userPlan, setUserPlan] = useState('basico');
  const [isAdmin, setIsAdmin] = useState(false);

  const [beats, setBeats] = useState([]);
  const [favorites, setFavorites] = useState([]);

  const [cart, setCart] = useState(() => {
    const savedCart = localStorage.getItem('cart');
    return savedCart ? JSON.parse(savedCart) : [];
  });

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(cart));
  }, [cart]);

  const [selectedBeat, setSelectedBeat] = useState(null);
  const [promotedBeats, setPromotedBeats] = useState([]);
  const scrollContainerRef = useRef(null);
  const [showLeftArrow, setShowLeftArrow] = useState(false);
  const [showRightArrow, setShowRightArrow] = useState(true);
  const [heroIndex, setHeroIndex] = useState(0);
  const [currentBeat, setCurrentBeat] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const audioRef = useRef(null);

  // --- LÓGICA DE DATOS ---
  const fetchUserData = async (userId) => {
    try {
      const { data, error } = await supabase.from('profiles').select('plan, is_admin').eq('id', userId).single();
      if (error) throw error;
      if (data) {
        setUserPlan(data.plan || 'basico');
        setIsAdmin(data.is_admin || false);
      }
    } catch (error) {
      console.error('Error al obtener datos del perfil:', error.message);
      setUserPlan('basico');
      setIsAdmin(false);
    }
  };

  const fetchFavorites = async (userId) => {
    try {
      const { data, error } = await supabase.from('favorites').select(`beat_id, created_at, beats (*)`).eq('user_id', userId);
      if (error) throw error;
      const favBeatsRaw = data.map(fav => ({ ...fav.beats, added_to_favorites_at: fav.created_at }));
      const producerIds = [...new Set(favBeatsRaw.map(b => b.producer_id))];
      const { data: profilesData } = await supabase.from('profiles').select('id, username').in('id', producerIds);
      const favBeats = favBeatsRaw.map(beat => {
        const profile = profilesData?.find(p => p.id === beat.producer_id);
        return { ...beat, producer_name: profile ? profile.username : 'Productor' };
      });
      setFavorites(favBeats);
    } catch (error) {
      console.error("Error al cargar favoritos:", error);
    }
  };

  const fetchApprovedBeats = async () => {
    const { data: beatsData, error: beatsError } = await supabase.from('beats').select('*').eq('status', 'approved').order('created_at', { ascending: false });
    if (!beatsError && beatsData) {
      const producerIds = [...new Set(beatsData.map(b => b.producer_id))];
      const { data: profilesData } = await supabase.from('profiles').select('id, username').in('id', producerIds);
      const beatsWithProducers = beatsData.map(beat => {
        const profile = profilesData?.find(p => p.id === beat.producer_id);
        return { ...beat, producer_name: profile ? profile.username : 'Productor' };
      });
      setBeats(beatsWithProducers);
      const now = new Date().getTime(); 
      const promo = beatsWithProducers.filter(beat => {
        const isPromoted = beat.is_promoted === true;
        if (!beat.promoted_until) return false;
        const expirationString = beat.promoted_until.replace(' ', 'T');
        const expirationTime = new Date(expirationString).getTime();
        return isPromoted && expirationTime > now;
      });
      setPromotedBeats(promo);
    }
  };

  const handleScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
      setShowLeftArrow(scrollLeft > 0);
      setShowRightArrow(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  const scrollLeft = () => { if (scrollContainerRef.current) scrollContainerRef.current.scrollBy({ left: -350, behavior: 'smooth' }); };
  const scrollRight = () => { if (scrollContainerRef.current) scrollContainerRef.current.scrollBy({ left: 350, behavior: 'smooth' }); };

  useEffect(() => {
    const interval = setInterval(() => { setHeroIndex(prev => (prev === HERO_IMAGES.length - 1 ? 0 : prev + 1)); }, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchApprovedBeats();
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) { fetchUserData(session.user.id); fetchFavorites(session.user.id); }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === 'SIGNED_IN' && session) {
        fetchUserData(session.user.id);
        fetchFavorites(session.user.id);
        const bannerDismissed = sessionStorage.getItem('welcomeBannerDismissed');
        if (!bannerDismissed) setShowWelcomeBanner(true);
      } else if (event === 'SIGNED_OUT') {
        setShowWelcomeBanner(false);
        setUserPlan('basico');
        setIsAdmin(false);
        setFavorites([]);
        sessionStorage.removeItem('welcomeBannerDismissed');
        navigate('/'); 
        setSelectedBeat(null);
        handleClosePlayer();
      }
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => { if (scrollContainerRef.current) handleScroll(); }, [promotedBeats]);
  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) audioRef.current.play().catch(e => console.log("Interacción requerida", e));
      else audioRef.current.pause();
    }
  }, [isPlaying, currentBeat]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      const duration = audioRef.current.duration;
      if (duration) setProgress((current / duration) * 100);
    }
  };

  const handleAudioEnded = () => { setIsPlaying(false); setProgress(0); };

  const playBeat = async (beat) => {
    if (currentBeat?.id === beat.id) {
      setIsPlaying(!isPlaying);
    } else {
      setCurrentBeat(beat);
      setIsPlaying(true);
      setProgress(0);
      if (session?.user?.id) {
        try {
          await supabase.from('listening_history').upsert({ user_id: session.user.id, beat_id: beat.id, played_at: new Date().toISOString() }, { onConflict: 'user_id,beat_id' });
        } catch (err) { console.error('Error guardando historial:', err); }
      }
      try {
        const fileKey = beat.preview_url.split('mixut-previews.s3.filebase.io/')[1];
        if (!fileKey) throw new Error("URL de preview inválida");
        const command = new GetObjectCommand({ Bucket: 'mixut-previews', Key: fileKey });
        const signedUrl = await getSignedUrl(filebase, command, { expiresIn: 3600 });
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.src = signedUrl;
          audioRef.current.load();
          audioRef.current.play().catch(e => console.log("Error reproduciendo:", e));
        }
      } catch (error) {
        console.error("Error generando URL firmada:", error);
        alert("No se pudo cargar el audio. Revisa la consola.");
        setCurrentBeat(null);
        setIsPlaying(false);
      }
    }
  };

  const handleClosePlayer = () => {
    setIsPlaying(false);
    setCurrentBeat(null);
    setProgress(0);
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.src = ''; }
  };

  const handleToggleFavorite = async (id) => {
    if (!session) { openAuth(false); return; }
    const isCurrentlyFavorite = favorites.some(f => f.id === id);
    if (isCurrentlyFavorite) setFavorites(prev => prev.filter(f => f.id !== id));
    else {
      const beatToAdd = beats.find(b => b.id === id) || selectedBeat; 
      if (beatToAdd) setFavorites(prev => [...prev, beatToAdd]);
    }
    try {
      if (isCurrentlyFavorite) await supabase.from('favorites').delete().eq('user_id', session.user.id).eq('beat_id', id);
      else await supabase.from('favorites').insert({ user_id: session.user.id, beat_id: id });
    } catch (error) {
      console.error("Error al actualizar favorito en DB:", error);
      fetchFavorites(session.user.id);
    }
  };

  const toggleFavorite = (id, e) => { if (e) e.stopPropagation(); handleToggleFavorite(id); };
  
  // --- NAVEGACIÓN CON RUTAS ---
  const goToBeatDetail = (beat) => {
    setSelectedBeat(beat);
    navigate(`/beat/${beat.id}`); 
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addToCart = (beat) => { if (!cart.some(b => b.id === beat.id)) setCart([...cart, beat]); };
  const removeFromCart = (beatId) => { setCart(cart.filter(b => b.id !== beatId)); };
  const clearCart = () => { setCart([]); };

  const calculateDiscount = (price, discount, duration) => {
    if (!discount || discount <= 0) return null;
    const finalPrice = price - (price * (discount / 100));
    return { finalPrice: finalPrice.toFixed(2), discount, duration: duration || 'Tiempo limitado' };
  };

  const filteredPromoted = promotedBeats;
  const closeWelcomeBanner = () => { setShowWelcomeBanner(false); sessionStorage.setItem('welcomeBannerDismissed', 'true'); };

  const openAuth = (registerMode) => { setIsRegistering(registerMode); setShowAuthModal(true); };
  const handleLogout = async () => { await supabase.auth.signOut(); };
  const handleStartSelling = () => { if (session) navigate('/pricing'); else openAuth(true); }; 

  return (
    <div className="app-container">
      <audio ref={audioRef} onTimeUpdate={handleTimeUpdate} onEnded={handleAudioEnded} />

      {/* --- REPRODUCTOR GLOBAL FLOTANTE --- */}
      {currentBeat && (
        <div className="global-player">
          <div className="player-left">
            <img src={currentBeat.cover_url} alt="Cover" className="player-cover" />
            <div className="player-details">
              <h4>{currentBeat.title}</h4>
              <div className="player-meta-row">
                <span style={{ marginRight: '20px' }}>{currentBeat.producer_name}</span>
                <span>{currentBeat.bpm} BPM</span>
              </div>
            </div>
          </div>
          <div className="player-center">
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px', marginBottom: '5px' }}>
              <button className="play-pause-btn" onClick={() => setIsPlaying(!isPlaying)}>
                {isPlaying ? '⏸' : '▶'}
              </button>
            </div>
            <div className="progress-container">
              <div className="progress-bar-bg">
                <div className="progress-bar-fill" style={{ width: `${progress}%` }}></div>
              </div>
            </div>
          </div>
          <div className="player-right">
            <button className={`heart-btn ${favorites.some(f => f.id === currentBeat.id) ? 'active' : ''}`} onClick={(e) => toggleFavorite(currentBeat.id, e)}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill={favorites.some(f => f.id === currentBeat.id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
            </button>
            <button className="player-buy-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '8px' }}><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
              ${calculateDiscount(currentBeat.price, currentBeat.discount, currentBeat.discount_duration)?.finalPrice || currentBeat.price}
            </button>
            <button onClick={handleClosePlayer} className="close-player-btn">×</button>
          </div>
        </div>
      )}
       
      <Navbar
        onOpenAuth={openAuth}
        session={session}
        onLogout={handleLogout}
        onStartSelling={handleStartSelling}
        onGoToMyBeats={() => navigate('/mybeats')}
        isAdmin={isAdmin}
        onGoToModeration={() => navigate('/moderation')}
        onGoHome={() => navigate('/')}
        onGoToPanel={() => navigate('/panel')}
        onGoToFavorites={() => navigate('/favorites')}
        onGoToCB={() => navigate('/cb')}
        onGoToHistory={() => navigate('/history')} 
        onGoToExplore={() => navigate('/beats')}
        onGoToPlan={() => navigate('/plan')}
        onGoToEditProfile={() => navigate('/edit-profile')}
        onGoToMessages={() => navigate('/messages')}
        cartCount={cart.length} 
        onGoToCart={() => navigate('/cart')} 
        
        onSearch={(query, type) => {
          setSearchQuery(query);
          setSearchType(type);
          navigate('/search'); 
        }} 
        
        currentPage={location.pathname.replace('/', '') || 'home'}
        userPlan={userPlan}  
        externalSearchQuery={searchQuery} 
        
        // ACTUALIZADO: Navegación dinámica a perfiles
        onGoToUser={(userId) => navigate(`/user/${userId}`)}

        onGoToBeat={goToBeatDetail}
      />

      <Routes>
        <Route path="/" element={
          <>
            <header className="hero">
              {HERO_IMAGES.map((img, index) => (
                <div key={index} className={`hero-slide ${index === heroIndex ? 'active' : ''}`} style={{ backgroundImage: `url(${img})` }} />
              ))}
              <div className="hero-overlay" />
              <button className="hero-nav-btn hero-prev" onClick={() => setHeroIndex(heroIndex === 0 ? HERO_IMAGES.length - 1 : heroIndex - 1)}>❮</button>
              <button className="hero-nav-btn hero-next" onClick={() => setHeroIndex(heroIndex === HERO_IMAGES.length - 1 ? 0 : heroIndex + 1)}>❯</button>

              <div className="hero-content">
                <h1>COMPRA Y VENDE BEATS EN LINEA</h1>
                <form className="search-bar" onSubmit={(e) => { e.preventDefault(); if (searchQuery.trim()) { setSearchType('beats'); navigate('/search'); } }}>
                  <input type="text" placeholder="Buscar por título, tags, BPM, key o precio..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                  <button type="submit">Search</button>
                </form>
              </div>
            </header>

            <main className="main-content">
              {session && showWelcomeBanner && (
                <div className="welcome-banner">
                  <span>Bienvenido de nuevo, <strong>{session.user.user_metadata?.username || session.user.email}</strong></span>
                  <button className="close-banner-btn" onClick={closeWelcomeBanner}>×</button>
                </div>
              )}

              <div className="promoted-section">
                <div className="promoted-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2>Mejores beats</h2>
                  <button className="btn-see-more" onClick={() => navigate('/beats')}>
                    Ver más
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                  </button>
                </div>

                {filteredPromoted.length > 0 ? (
                  <div className="promoted-carousel-wrapper">
                    {showLeftArrow && <button className="scroll-btn left-btn" onClick={scrollLeft}>❮</button>}
                    <div className="promoted-container" ref={scrollContainerRef} onScroll={handleScroll}>
                      {filteredPromoted.map((beat) => {
                        const discountInfo = calculateDiscount(beat.price, beat.discount, beat.discount_duration);
                        const finalPriceUSD = discountInfo ? parseFloat(discountInfo.finalPrice) : parseFloat(beat.price);
                        const cbPrice = Math.round(finalPriceUSD * 10);
                        return (
                          <div className="promoted-item" key={beat.id}>
                            <div className="beat-card">
                              <div className="beat-cover-container" onClick={() => playBeat(beat)} style={{ position: 'relative' }}>
                                <img src={beat.cover_url || 'https://via.placeholder.com/300'} alt={beat.title} className="beat-cover" />
                                {beat.discount > 0 && (
                                  <div style={{ position: 'absolute', top: '10px', right: '10px', background: '#ef4444', color: 'white', padding: '4px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', zIndex: 10, boxShadow: '0 2px 5px rgba(0,0,0,0.3)' }}>
                                    -{beat.discount}%
                                  </div>
                                )}
                                <div className="play-overlay">
                                  {currentBeat?.id === beat.id && isPlaying ? (
                                    <svg width="45" height="45" viewBox="0 0 24 24" fill="white"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                                  ) : (
                                    <svg width="45" height="45" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>
                                  )}
                                </div>
                              </div>
                              <div className="beat-info">
                                <div className="beat-title" onClick={() => goToBeatDetail(beat)} style={{ cursor: 'pointer' }} title="Ver detalles del beat">{beat.title}</div>
                                {/* HACEMOS CLICKABLE EL PRODUCTOR EN LA PÁGINA DE INICIO */}
                                <div 
                                  className="beat-producer" 
                                  onClick={() => navigate(`/user/${beat.producer_id}`)}
                                  style={{ cursor: 'pointer', transition: 'color 0.2s' }}
                                  onMouseEnter={(e) => e.currentTarget.style.color = '#A855F7'}
                                  onMouseLeave={(e) => e.currentTarget.style.color = '#a1a1aa'}
                                >
                                  {beat.producer_name}
                                </div>
                                <button className="btn-buy-beat" onClick={() => goToBeatDetail(beat)} title="Ver detalles del beat" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '4px' }}>
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
                                  <span>${finalPriceUSD}</span>
                                  <span style={{ fontSize: '11px', color: '#a1a1aa', marginLeft: '4px' }}>({cbPrice} CB)</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {showRightArrow && <button className="scroll-btn right-btn" onClick={scrollRight}>❯</button>}
                  </div>
                ) : (
                  <div className="no-beats">No hay beats promocionados en este momento.</div>
                )}
              </div>
            </main>
          </>
        } />

        <Route path="/beats" element={<Beats beats={beats} onPlay={playBeat} isPlaying={isPlaying} currentBeatId={currentBeat?.id} onGoToDetail={goToBeatDetail} onToggleFavorite={handleToggleFavorite} favorites={favorites} onBack={() => navigate('/')} />} />
        
        <Route path="/search" element={<SearchResults query={searchQuery} searchType={searchType} onBack={() => navigate('/')} onPlay={playBeat} isPlaying={isPlaying} currentBeatId={currentBeat?.id} onGoToDetail={goToBeatDetail} onGoToUser={(userId) => navigate(`/user/${userId}`)} />} />
        
        {/* RUTA DINÁMICA PARA EL BEAT DETAIL (AÑADIDO onGoToUser) */}
        <Route path="/beat/:id" element={
          <BeatDetail 
            beat={selectedBeat} 
            onBack={() => { navigate('/'); setSelectedBeat(null); }} 
            onPlay={playBeat} 
            isPlaying={isPlaying} 
            currentBeatId={currentBeat?.id} 
            onToggleFavorite={handleToggleFavorite} 
            favorites={favorites} 
            session={session} 
            addToCart={addToCart} 
            onGoToUser={(userId) => navigate(`/user/${userId}`)} 
          />
        } />

        <Route path="/favorites" element={<Favoritos favorites={favorites} onBack={() => navigate('/')} onPlay={playBeat} isPlaying={isPlaying} currentBeatId={currentBeat?.id} onToggleFavorite={handleToggleFavorite} session={session} onGoToDetail={goToBeatDetail} />} />
        <Route path="/history" element={<History session={session} onBack={() => navigate('/')} onPlay={playBeat} isPlaying={isPlaying} currentBeatId={currentBeat?.id} onGoToDetail={goToBeatDetail} stopGlobalPlayer={handleClosePlayer} />} />
        <Route path="/cart" element={<Carrito cart={cart} session={session} onBack={() => navigate('/')} onExplore={() => navigate('/beats')} onRemoveFromCart={removeFromCart} onClearCart={clearCart} onPlay={playBeat} isPlaying={isPlaying} currentBeatId={currentBeat?.id} onGoToDetail={goToBeatDetail} />} />
        <Route path="/cb" element={<CB session={session} onBack={() => navigate('/')} />} />
        <Route path="/plan" element={<Plan onBack={() => navigate('/')} onGoToPricing={() => navigate('/pricing')} />} />
        
        {/* RUTA DINÁMICA PARA EL PERFIL DE USUARIO */}
        <Route path="/user/:id" element={
          <UserProfile 
            onBack={() => navigate('/')} 
            onPlay={playBeat} 
            isPlaying={isPlaying} 
            currentBeatId={currentBeat?.id} 
            onGoToDetail={goToBeatDetail} 
            onGoToMessages={() => navigate('/messages')} 
          />
        } />

        <Route path="/edit-profile" element={<EditProfile session={session} onBack={() => navigate('/')} onGoToProfile={() => navigate(`/user/${session.user.id}`)} />} />
        <Route path="/messages" element={<Messages session={session} onGoToUser={(userId) => navigate(`/user/${userId}`)} />} />
        <Route path="/pricing" element={<Pricing onBack={() => navigate('/')} onGoToMyBeats={() => navigate('/mybeats')} />} />
        <Route path="/mybeats" element={<MyBeats session={session} userPlan={userPlan} onBack={() => navigate('/')} />} />
        
        <Route path="/moderation" element={isAdmin ? <Moderation onBack={() => navigate('/')} onViewBeat={(beat) => { setSelectedBeat(beat); navigate(`/beat/${beat.id}`); }} /> : <div style={{ color: 'white', textAlign: 'center', marginTop: '100px' }}>Acceso denegado.</div>} />
        
        <Route path="/panel" element={
          <Panel 
            session={session} 
            userPlan={userPlan} 
            onBack={() => navigate('/')} 
            onGoToEditProfile={() => navigate('/edit-profile')} 
            onGoToDetail={goToBeatDetail} 
          />
        } />
        <Route path="/terminos-servicios" element={<TerminosServicios onBack={() => navigate(-1)} />} />
      </Routes>

      <AuthModal 
        isOpen={showAuthModal} 
        onClose={() => setShowAuthModal(false)} 
        defaultRegister={isRegistering} 
      />
    </div>
  );
}

export default App;