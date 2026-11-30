import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
// --- IMPORTS PARA FILEBASE ---
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { filebase } from './filebaseClient';
import './Panel.css';

const CB_TO_USD_RATE = 0.10;

// --- FUNCIÓN PARA DESCARGAR DESDE FILEBASE ---
const downloadFilebaseFile = async (fileKey) => {
  if (!fileKey) throw new Error('Este beat no tiene un archivo asociado.');

  let cleanKey = fileKey;
  if (fileKey.includes('http')) {
    if (fileKey.includes('ipfs') || fileKey.includes('w3s.link')) {
      throw new Error('Este archivo está guardado en el formato antiguo de Web3.Storage. Contacta a soporte.');
    }
    cleanKey = fileKey.split('.io/')[1] || fileKey.split('.com/')[1] || fileKey;
  }
  
  const command = new GetObjectCommand({ Bucket: 'mixut-previews', Key: cleanKey });
  const signedUrl = await getSignedUrl(filebase, command, { expiresIn: 3600 });
  
  const response = await fetch(signedUrl);
  if (!response.ok) throw new Error('No se pudo descargar el archivo. Inténtalo de nuevo.');
  
  return await response.blob();
};

export default function Panel({ session, onBack, onGoToEditProfile, onGoToUser, onGoToDetail }) {
  const [activeTab, setActiveTab] = useState('profile');
  const [loading, setLoading] = useState(true);

  const [profileData, setProfileData] = useState(null);
  const [stats, setStats] = useState({ followers: 0, following: 0, totalBeats: 0 });
  const [myBeats, setMyBeats] = useState([]);
  const [purchases, setPurchases] = useState([]);
  
  const [totalSpentCB, setTotalSpentCB] = useState(0);
  const [totalSpentUSD, setTotalSpentUSD] = useState(0);
  const [downloadingId, setDownloadingId] = useState(null);

  // --- ESTADOS PARA BORRAR CUENTA ---
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const fetchPanelData = async () => {
      if (!session?.user?.id) {
        setLoading(false);
        return;
      }
      setLoading(true);

      try {
        const { data: profile } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
        setProfileData(profile);

        const { count: followers } = await supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', session.user.id);
        const { count: following } = await supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', session.user.id);
        const { data: beatsData } = await supabase.from('beats').select('*').eq('producer_id', session.user.id).order('created_at', { ascending: false });

        setStats({
          followers: followers || 0,
          following: following || 0,
          totalBeats: beatsData?.length || 0
        });
        setMyBeats(beatsData || []);

        const { data: txData, error: txError } = await supabase
          .from('transactions')
          .select('*')
          .eq('buyer_id', session.user.id)
          .eq('status', 'completed')
          .order('created_at', { ascending: false });

        if (!txError && txData && txData.length > 0) {
          const beatIds = txData.map(tx => tx.beat_id);
          const { data: boughtBeats } = await supabase
            .from('beats')
            .select('id, title, cover_url, license_pdf_url, master_sia_id')
            .in('id', beatIds);

          const formattedPurchases = txData.map(tx => ({
            ...tx,
            beats: boughtBeats?.find(b => b.id === tx.beat_id) || { title: 'Beat no encontrado', cover_url: '' }
          }));

          setPurchases(formattedPurchases);
          const totalCB = formattedPurchases.reduce((acc, curr) => acc + (Number(curr.amount_cb) || 0), 0);
          setTotalSpentCB(totalCB);
          setTotalSpentUSD(totalCB * CB_TO_USD_RATE);
        }
      } catch (error) {
        console.error("Error general cargando panel:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPanelData();
  }, [session]);

  const formatDate = (dateString) => {
    if (!dateString) return 'Desconocido';
    return new Date(dateString).toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const handleDownloadBeat = async (tx) => {
    const fileKey = tx.beats?.master_sia_id;
    if (!fileKey) return alert("Este beat no tiene un archivo asociado para descargar.");

    setDownloadingId(tx.id);
    try {
      const blob = await downloadFilebaseFile(fileKey);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${tx.beats.title.replace(/[^a-z0-9]/gi, '_')}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Error al descargar:", error);
      alert("Hubo un error al descargar el beat. Por favor, intenta de nuevo.");
    } finally {
      setDownloadingId(null);
    }
  };

  // --- LÓGICA PARA BORRAR LA CUENTA (SOLO CONFIRMACIÓN) ---
  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError('');
    setDeleteLoading(true);

    try {
      // Llamamos a la Edge Function para borrar la cuenta definitivamente
      const { error: deleteError } = await supabase.functions.invoke('delete-account');

      if (deleteError) throw deleteError;

      // Éxito: Cerramos sesión y redirigimos
      await supabase.auth.signOut();
      window.location.href = '/';
      
    } catch (error) {
      console.error("Error al borrar cuenta:", error);
      
      // Extraer el error real de la Edge Function
      let mensajeReal = error.message;
      if (error.context && typeof error.context.json === 'function') {
        try {
          const errorBody = await error.context.json();
          mensajeReal = errorBody.error || mensajeReal;
        } catch (e) {}
      }
      
      setDeleteError(mensajeReal || "Hubo un error al intentar borrar tu cuenta.");
      setDeleteLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="panel-loading">
        <div className="spinner"></div>
        <p>Cargando tu panel...</p>
      </div>
    );
  }

  const displayUsername = profileData?.username || session?.user?.user_metadata?.username || 'Usuario';
  const displayDescription = profileData?.description || 'Sin biografía aún.';
  const displayAvatar = profileData?.avatar_url || session?.user?.user_metadata?.avatar_url;

  return (
    <div className="panel-page animate-fade-in">
      <div className="panel-header">
        <button className="panel-back-btn" onClick={onBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
          Volver
        </button>
        <h1>Mi Panel de Control</h1>
      </div>

      <div className="panel-layout">
        <aside className="panel-sidebar">
          <button className={`panel-tab ${activeTab === 'profile' ? 'active' : ''}`} onClick={() => setActiveTab('profile')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
            Mi Perfil
          </button>
          <button className={`panel-tab ${activeTab === 'my-beats' ? 'active' : ''}`} onClick={() => setActiveTab('my-beats')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>
            Mis Beats
          </button>
          <button className={`panel-tab ${activeTab === 'purchases' ? 'active' : ''}`} onClick={() => setActiveTab('purchases')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
            Mis Compras
          </button>
        </aside>

        <main className="panel-content animate-slide-up">
          
          {activeTab === 'profile' && (
            <div className="panel-profile-section">
              <div className="profile-banner" style={{ backgroundImage: profileData?.banner_url ? `url(${profileData.banner_url})` : 'linear-gradient(135deg, #18181b, #3b0764)' }}></div>
              <div className="profile-info-container">
                <div className="profile-avatar-wrapper">
                  {displayAvatar ? <img src={displayAvatar} alt="Avatar" className="profile-avatar" /> : <div className="profile-avatar-placeholder">{displayUsername.charAt(0).toUpperCase()}</div>}
                </div>
                <div className="profile-details">
                  <h2>{displayUsername}</h2>
                  <p className="profile-bio">{displayDescription}</p>
                  <p className="profile-joined">Miembro desde: {formatDate(session?.user?.created_at)}</p>
                  <div className="profile-stats-row">
                    <div className="p-stat"><span>{stats.followers}</span> Seguidores</div>
                    <div className="p-stat"><span>{stats.following}</span> Siguiendo</div>
                    <div className="p-stat"><span>{stats.totalBeats}</span> Beats</div>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', marginTop: '10px' }}>
                    <button className="btn-edit-profile" onClick={onGoToEditProfile}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                      Editar Perfil
                    </button>

                    {/* BOTÓN DE BORRAR CUENTA */}
                    <button 
                      onClick={() => setShowDeleteModal(true)}
                      style={{
                        background: 'transparent',
                        border: '1px solid #ef4444',
                        color: '#ef4444',
                        padding: '10px 20px',
                        borderRadius: '8px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)' }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                      Eliminar Cuenta
                    </button>
                  </div>

                </div>
              </div>
            </div>
          )}

          {activeTab === 'my-beats' && (
            <div className="panel-beats-section">
              <h2 className="section-title">Mis Beats Subidos</h2>
              {myBeats.length === 0 ? (
                <div className="empty-state">Aún no has subido ningún beat.</div>
              ) : (
                <div className="panel-beats-list">
                  {myBeats.map(beat => (
                    <div className="panel-beat-row" key={beat.id}>
                      <img src={beat.cover_url} alt={beat.title} className="pb-cover" onClick={() => onGoToDetail(beat)} />
                      <div className="pb-info" onClick={() => onGoToDetail(beat)}>
                        <h3>{beat.title}</h3>
                        <p>{beat.status === 'approved' ? 'Aprobado' : 'En revisión'} • {formatDate(beat.created_at)}</p>
                      </div>
                      <div className="pb-stats">
                        <div className="pb-stat"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a1a1aa" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg><span>{beat.plays || 0} Plays</span></div>
                        <div className="pb-stat"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#00e676" strokeWidth="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg><span>{beat.sales_count || 0} Ventas</span></div>
                      </div>
                      {beat.license_pdf_url && (
                        <a href={beat.license_pdf_url} target="_blank" rel="noreferrer" className="btn-download-pdf">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>PDF
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'purchases' && (
            <div className="panel-purchases-section">
              <div className="purchases-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="section-title">Historial de Compras</h2>
                <div className="total-spent-box" style={{ background: 'rgba(0, 230, 118, 0.1)', border: '1px solid rgba(0, 230, 118, 0.3)', padding: '10px 20px', borderRadius: '8px', textAlign: 'right' }}>
                  <span style={{ fontSize: '12px', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Total Gastado:</span>
                  <h3 style={{ color: '#00e676', margin: 0, fontSize: '20px' }}>${totalSpentUSD.toFixed(2)} USD</h3>
                  <span style={{ fontSize: '13px', color: '#a855f7', fontWeight: 'bold' }}>{totalSpentCB.toLocaleString()} CB</span>
                </div>
              </div>

              {purchases.length === 0 ? (
                <div className="empty-state">Aún no has comprado ningún beat.</div>
              ) : (
                <div className="panel-purchases-list">
                  {purchases.map(tx => {
                    const txAmount = tx.amount_cb || 0;
                    const txUSD = (txAmount * CB_TO_USD_RATE).toFixed(2);

                    return (
                      <div className="purchase-row" key={tx.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '15px', background: '#18181b', borderRadius: '12px', marginBottom: '10px' }}>
                        
                        <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flex: 1 }}>
                          <img src={tx.beats?.cover_url} alt="Cover" className="p-cover" style={{ width: '60px', height: '60px', borderRadius: '8px', objectFit: 'cover' }} />
                          <div className="p-info">
                            <h3 style={{ margin: '0 0 5px 0', fontSize: '16px' }}>{tx.beats?.title}</h3>
                            <p style={{ margin: 0, fontSize: '13px', color: '#a1a1aa' }}>Comprado el {formatDate(tx.created_at)}</p>
                          </div>
                        </div>

                        <div className="p-price" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', marginRight: '20px' }}>
                          <span style={{ fontWeight: 'bold', color: '#a855f7', fontSize: '16px' }}>{txAmount} CB</span>
                          <span style={{ fontSize: '12px', color: '#a1a1aa' }}>(${txUSD} USD)</span>
                        </div>

                        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                          <button 
                            onClick={() => handleDownloadBeat(tx)}
                            disabled={downloadingId === tx.id || !tx.beats?.master_sia_id}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', background: downloadingId === tx.id ? '#3f3f46' : '#2563eb', color: 'white', border: 'none', padding: '10px 15px', borderRadius: '8px', fontWeight: 'bold', cursor: downloadingId === tx.id ? 'wait' : 'pointer', opacity: !tx.beats?.master_sia_id ? 0.5 : 1 }}
                            title={!tx.beats?.master_sia_id ? "Archivo no disponible" : "Descargar ZIP"}
                          >
                            {downloadingId === tx.id ? (
                              <span>Descargando...</span>
                            ) : (
                              <>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                                ZIP
                              </>
                            )}
                          </button>

                          {tx.beats?.license_pdf_url || tx.license_pdf_url ? (
                            <a href={tx.license_pdf_url || tx.beats?.license_pdf_url} target="_blank" rel="noreferrer" className="btn-download-pdf bought" style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#27272a', color: 'white', textDecoration: 'none', padding: '10px 15px', borderRadius: '8px', fontWeight: 'bold', border: '1px solid #3f3f46' }}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                              PDF
                            </a>
                          ) : (
                            <span style={{ fontSize: '13px', color: '#a1a1aa' }}>Sin PDF</span>
                          )}
                        </div>

                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* MODAL DE ELIMINACIÓN DE CUENTA (SOLO CONFIRMACIÓN) */}
      {showDeleteModal && (
        <div className="custom-modal-overlay" style={{ zIndex: 9999, position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
          <div className="custom-modal" style={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: '16px', width: '100%', maxWidth: '400px', padding: '25px', color: '#fff', boxShadow: '0 10px 40px rgba(0,0,0,0.5)' }}>
            <h2 style={{ margin: '0 0 15px 0', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
              Eliminar Cuenta
            </h2>
            
            <p style={{ color: '#a1a1aa', fontSize: '14px', lineHeight: '1.5', marginBottom: '20px' }}>
              Esta acción es <strong>permanente</strong> y no se puede deshacer. Se borrarán todos tus beats, compras y datos asociados.
            </p>

            {deleteError && (
              <div style={{ padding: '10px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '8px', fontSize: '13px', border: '1px solid #ef4444', marginBottom: '20px', wordBreak: 'break-word' }}>
                {deleteError}
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px' }}>
              <button 
                type="button" 
                onClick={() => { setShowDeleteModal(false); setDeleteError(''); }}
                style={{ flex: 1, padding: '12px', borderRadius: '8px', border: 'none', background: '#27272a', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}
              >
                Cancelar
              </button>
              <button 
                onClick={handleDeleteAccount}
                disabled={deleteLoading}
                style={{ flex: 1, padding: '12px', borderRadius: '8px', border: 'none', background: '#ef4444', color: '#fff', fontWeight: 'bold', cursor: deleteLoading ? 'not-allowed' : 'pointer', opacity: deleteLoading ? 0.7 : 1 }}
              >
                {deleteLoading ? 'Eliminando...' : 'Eliminar Definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}