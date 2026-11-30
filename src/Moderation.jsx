import { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import { filebase } from './filebaseClient';
import { GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { initSia, Builder, AppKey } from '@siafoundation/sia-storage';
import './Moderation.css';

const SIA_APP_ID = 'D13A9BC3F032B9FFCAA0EE355DE56FF4891E37D17E16A340CD66B51E46CA5119'; 

export default function Moderation({ onBack, onViewBeat, onGoToUser }) {
  const [activeTab, setActiveTab] = useState('pending'); 
  const [pendingBeats, setPendingBeats] = useState([]);
  const [reports, setReports] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]); // <-- NUEVO ESTADO
  const [loading, setLoading] = useState(true);
  const [playingId, setPlayingId] = useState(null);
  const audioRef = useRef(null);

  // --- ESTADOS PARA NOTIFICACIONES GLOBALES ---
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastImage, setBroadcastImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // --- ESTADO PARA EL MODAL DE HASH DE TRANSACCIÓN ---
  const [txModal, setTxModal] = useState({ isOpen: false, withdrawalId: null, txHash: '' });
  const [processingWithdrawal, setProcessingWithdrawal] = useState(null);

  const [modalState, setModalState] = useState({ 
    isOpen: false, type: 'alert', title: '', message: '', isDanger: false, onConfirm: null 
  });

  const showAlert = (message, title = 'Aviso') => {
    setModalState({ isOpen: true, type: 'alert', title, message, isDanger: false, onConfirm: null });
  };

  const showConfirm = (message, onConfirm, title = 'Confirmación', isDanger = false) => {
    setModalState({ isOpen: true, type: 'confirm', title, message, isDanger, onConfirm });
  };

  const fetchData = async () => {
    setLoading(true);
    
    // 1. Beats Pendientes
    const { data: beatsData, error: beatsError } = await supabase.from('beats').select('*').eq('status', 'pending').order('created_at', { ascending: false });
    if (!beatsError && beatsData) setPendingBeats(beatsData);

    // 2. Reportes
    const { data: reportsData, error: reportsError } = await supabase
      .from('reports')
      .select(`
        id, reason, created_at, reporter_id, reported_user_id,
        beats (id, title, cover_url, price, bpm, preview_url, master_sia_id, key, tags, description, producer_id, created_at),
        reporter:profiles!reporter_id (username),
        reported_user:profiles!reported_user_id (username, avatar_url)
      `)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (!reportsError && reportsData) setReports(reportsData);

    // 3. Solicitudes de Retiro (NUEVO)
    const { data: withdrawalsData, error: withdrawalsError } = await supabase
      .from('withdrawal_requests')
      .select(`
        *,
        profiles (username, avatar_url)
      `)
      .order('status', { ascending: true }) // Pendientes primero
      .order('created_at', { ascending: false });

    if (!withdrawalsError && withdrawalsData) setWithdrawals(withdrawalsData);

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    return () => { if (audioRef.current) audioRef.current.pause(); };
  }, []);

  const playAudio = async (id, previewUrl) => {
    if (playingId === id) {
      audioRef.current.pause();
      setPlayingId(null);
      return;
    }
    try {
      const fileKey = previewUrl.split('mixut-previews.s3.filebase.io/')[1];
      if (!fileKey) throw new Error("Formato de URL inválido");

      const command = new GetObjectCommand({ Bucket: 'mixut-previews', Key: fileKey });
      const signedUrl = await getSignedUrl(filebase, command, { expiresIn: 3600 });

      if (audioRef.current) audioRef.current.pause();
      audioRef.current = new Audio(signedUrl);
      audioRef.current.play().catch(e => showAlert("No se pudo reproducir el audio.", "Error"));
      
      setPlayingId(id);
      audioRef.current.onended = () => setPlayingId(null);
    } catch (error) {
      showAlert("Error de conexión al cargar el audio.", "Error");
    }
  };

  const processDelete = async (beat) => {
    try {
      if (beat.preview_url) {
        const fileKey = beat.preview_url.split('mixut-previews.s3.filebase.io/')[1];
        if (fileKey) await filebase.send(new DeleteObjectCommand({ Bucket: 'mixut-previews', Key: fileKey })).catch(console.error);
      }
      if (beat.cover_url) {
        const coverFileName = beat.cover_url.split('/').pop();
        if (coverFileName) await supabase.storage.from('covers').remove([coverFileName]).catch(console.error);
      }
      if (beat.master_sia_id) {
        try {
          const savedAppKey = localStorage.getItem('sia_appKey');
          if (savedAppKey) {
            await initSia();
            const builder = new Builder('https://sia.storage', { appId: SIA_APP_ID, name: 'MIXUT', description: 'Delete', serviceUrl: window.location.origin });
            const sdk = await builder.connected(new AppKey(Uint8Array.fromHex(savedAppKey.trim())));
            const objectRef = await sdk.object(beat.master_sia_id);
            await sdk.unpinObject(objectRef).catch(console.error);
          }
        } catch (siaError) { console.error(siaError); }
      }
      const { error } = await supabase.from('beats').delete().eq('id', beat.id);
      if (error) throw error;
    } catch (error) { throw error; }
  };

  const handleBeatAction = async (beat, newStatus) => {
    const isRejecting = newStatus === 'rejected';
    const actionText = isRejecting ? 'rechazar y eliminar permanentemente' : 'aprobar';
    
    showConfirm(`¿Estás seguro de ${actionText} este beat?`, async () => {
      if (isRejecting) {
        try {
          await processDelete(beat);
          await supabase.from('reports').update({ status: 'resolved' }).eq('beat_id', beat.id).select();
          showAlert('Beat rechazado y sus archivos fueron eliminados.', 'Éxito');
        } catch (error) {
          showAlert('Error al eliminar: ' + error.message, 'Error Crítico');
          return;
        }
      } else {
        const { data, error } = await supabase.from('beats').update({ status: newStatus }).eq('id', beat.id).select();
        if (error) return showAlert('Error al actualizar: ' + error.message, 'Error');
        if (!data || data.length === 0) return showAlert('No se pudo aprobar el beat. Revisa RLS.', 'Error');
        showAlert('Beat aprobado correctamente.', 'Éxito');
      }
      setPendingBeats(pendingBeats.filter(b => b.id !== beat.id));
      setReports(reports.filter(r => r.beats?.id !== beat.id)); 
      if (playingId === beat.id && audioRef.current) { audioRef.current.pause(); setPlayingId(null); }
    }, 'Confirmar Acción', isRejecting);
  };

  const handleResolveReport = async (reportId) => {
    showConfirm('¿Marcar este reporte como resuelto?', async () => {
      const { data, error } = await supabase.from('reports').update({ status: 'resolved' }).eq('id', reportId).select();
      if (error) return showAlert('Error al resolver: ' + error.message, 'Error');
      if (!data || data.length === 0) return showAlert('No se pudo actualizar. Revisa RLS.', 'Error');
      setReports(reports.filter(r => r.id !== reportId));
      showAlert('Reporte descartado.', 'Éxito');
    });
  };

  // --- LÓGICA DE RETIROS ---
  const handleCompleteWithdrawal = async () => {
    if (!txModal.txHash.trim()) return showAlert("Debes ingresar el Hash de la transacción.", "Aviso");
    
    setProcessingWithdrawal(txModal.withdrawalId);
    try {
      const { error } = await supabase
        .from('withdrawal_requests')
        .update({ status: 'completed', tx_hash: txModal.txHash.trim() })
        .eq('id', txModal.withdrawalId);

      if (error) throw error;
      
      showAlert('Retiro completado exitosamente.', 'Éxito');
      setTxModal({ isOpen: false, withdrawalId: null, txHash: '' });
      fetchData(); // Recargar datos
    } catch (error) {
      showAlert('Error al actualizar: ' + error.message, 'Error');
    } finally {
      setProcessingWithdrawal(null);
    }
  };

  const handleRejectWithdrawal = (withdrawal) => {
    showConfirm('¿Rechazar este retiro? Se le devolverán los CB al usuario.', async () => {
      setProcessingWithdrawal(withdrawal.id);
      try {
        // 1. Devolver los CB usando la función RPC que ya tenemos
        const { error: rpcError } = await supabase.rpc('increment_cb_balance', {
          user_id: withdrawal.user_id,
          amount: withdrawal.cb_amount
        });
        if (rpcError) throw rpcError;

        // 2. Cambiar estado a rechazado
        const { error: updateError } = await supabase
          .from('withdrawal_requests')
          .update({ status: 'rejected' })
          .eq('id', withdrawal.id);
        if (updateError) throw updateError;

        showAlert('Retiro rechazado y saldo devuelto al usuario.', 'Éxito');
        fetchData();
      } catch (error) {
        showAlert('Error al rechazar: ' + error.message, 'Error');
      } finally {
        setProcessingWithdrawal(null);
      }
    }, 'Rechazar Retiro', true);
  };

  // --- MANEJO DE IMAGEN ---
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) return showAlert('La imagen no debe superar los 2MB.', 'Error');
      setBroadcastImage(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  // --- ENVIAR NOTIFICACIÓN GLOBAL CON IMAGEN Y TÍTULO ---
  const handleSendBroadcast = async () => {
    if (!broadcastMessage.trim()) return showAlert('El mensaje no puede estar vacío.', 'Aviso');

    showConfirm('¿Enviar esta notificación a TODOS los usuarios?', async () => {
      setSendingBroadcast(true);
      try {
        let uploadedImageUrl = null;

        if (broadcastImage) {
          const fileExt = broadcastImage.name.split('.').pop();
          const fileName = `notif-${Date.now()}.${fileExt}`;
          const { error: uploadError } = await supabase.storage.from('notifications').upload(fileName, broadcastImage);
          if (uploadError) throw uploadError;
          
          const { data: urlData } = supabase.storage.from('notifications').getPublicUrl(fileName);
          uploadedImageUrl = urlData.publicUrl;
        }

        const { data: users, error: usersError } = await supabase.from('profiles').select('id');
        if (usersError) throw usersError;

        const notificationsToInsert = users.map(user => ({
          user_id: user.id,
          type: 'system',
          title: broadcastTitle.trim() || 'Aviso Importante',
          content: broadcastMessage.trim(),
          image_url: uploadedImageUrl,
          is_read: false
        }));

        const { error: insertError } = await supabase.from('notifications').insert(notificationsToInsert);
        if (insertError) throw insertError;

        showAlert(`Notificación enviada exitosamente a ${users.length} usuarios.`, 'Éxito');
        
        setBroadcastTitle('');
        setBroadcastMessage('');
        setBroadcastImage(null);
        setImagePreview(null);
      } catch (error) {
        showAlert('Error al enviar: ' + error.message, 'Error');
      } finally {
        setSendingBroadcast(false);
      }
    }, 'Enviar Notificación Masiva');
  };

  // Contador de retiros pendientes
  const pendingWithdrawalsCount = withdrawals.filter(w => w.status === 'pending').length;

  return (
    <div className="moderation-page">
      
      {/* MODAL DE CONFIRMACIÓN / ALERTA GENERAL */}
      {modalState.isOpen && (
        <div className="custom-modal-overlay" style={{ zIndex: 3000 }}>
          <div className="custom-modal">
            <h3>{modalState.title}</h3>
            <p>{modalState.message}</p>
            <div className="custom-modal-buttons">
              {modalState.type === 'confirm' && (
                <button className="btn-modal-cancel" onClick={() => setModalState({ ...modalState, isOpen: false })}>Cancelar</button>
              )}
              <button className={modalState.isDanger ? 'btn-modal-danger' : 'btn-modal-confirm'} onClick={() => {
                setModalState({ ...modalState, isOpen: false });
                if (modalState.onConfirm) modalState.onConfirm();
              }}>
                {modalState.type === 'confirm' ? 'Aceptar' : 'Entendido'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA INGRESAR EL TX HASH DEL RETIRO */}
      {txModal.isOpen && (
        <div className="custom-modal-overlay" style={{ zIndex: 3000 }}>
          <div className="custom-modal" style={{ maxWidth: '450px' }}>
            <h3>Completar Retiro</h3>
            <p style={{ marginBottom: '15px', color: '#a1a1aa', fontSize: '14px' }}>
              Ingresa el Hash de la transacción (TXID) de la transferencia que acabas de hacer desde tu wallet. Esto servirá como comprobante.
            </p>
            <input 
              type="text" 
              placeholder="Ej. 0x123abc... o a1b2c3d4..."
              value={txModal.txHash}
              onChange={(e) => setTxModal({ ...txModal, txHash: e.target.value })}
              style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #3f3f46', background: '#09090b', color: '#fff', marginBottom: '20px', outline: 'none', fontFamily: 'monospace' }}
            />
            <div className="custom-modal-buttons">
              <button className="btn-modal-cancel" onClick={() => setTxModal({ isOpen: false, withdrawalId: null, txHash: '' })}>Cancelar</button>
              <button className="btn-modal-confirm" onClick={handleCompleteWithdrawal} disabled={processingWithdrawal !== null}>
                {processingWithdrawal ? 'Guardando...' : 'Confirmar Envío'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="moderation-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1>Panel de Moderación</h1>
          <p style={{ color: '#a1a1aa', marginTop: '5px' }}>Gestiona los beats, reportes y retiros de los usuarios.</p>
        </div>
        <button onClick={onBack} style={{ background: '#333', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', cursor: 'pointer' }}>Volver al inicio</button>
      </div>

      <div className="moderation-tabs">
        <button className={`mod-tab ${activeTab === 'pending' ? 'active' : ''}`} onClick={() => setActiveTab('pending')}>Beats Pendientes <span className="tab-badge">{pendingBeats.length}</span></button>
        <button className={`mod-tab ${activeTab === 'reports' ? 'active' : ''}`} onClick={() => setActiveTab('reports')}>Reportes <span className="tab-badge" style={{ background: reports.length > 0 ? '#ef4444' : '#333' }}>{reports.length}</span></button>
        
        {/* NUEVA PESTAÑA DE RETIROS */}
        <button className={`mod-tab ${activeTab === 'withdrawals' ? 'active' : ''}`} onClick={() => setActiveTab('withdrawals')}>
          Retiros 
          <span className="tab-badge" style={{ background: pendingWithdrawalsCount > 0 ? '#A855F7' : '#333' }}>
            {pendingWithdrawalsCount}
          </span>
        </button>

        <button className={`mod-tab ${activeTab === 'broadcast' ? 'active' : ''}`} onClick={() => setActiveTab('broadcast')}>Enviar Notificación Global</button>
      </div>

      {loading ? (
        <p style={{ color: '#a1a1aa', marginTop: '20px' }}>Cargando datos...</p>
      ) : (
        <>
          {/* ======================================================== */}
          {/* VISTA: BEATS PENDIENTES */}
          {/* ======================================================== */}
          {activeTab === 'pending' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '20px' }}>
              {pendingBeats.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', background: '#1a1a1a', borderRadius: '12px', border: '1px solid #27272a' }}>
                  <p style={{ color: '#a1a1aa', fontSize: '16px' }}>No hay beats pendientes de revisión. ¡Buen trabajo!</p>
                </div>
              ) : (
                pendingBeats.map(beat => (
                  <div key={beat.id} style={{ display: 'flex', gap: '20px', background: '#1a1a1a', padding: '15px', borderRadius: '12px', border: '1px solid #27272a', alignItems: 'center' }}>
                    <img src={beat.cover_url || 'https://via.placeholder.com/100'} alt={beat.title} style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '8px' }} />
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: '0 0 5px 0', fontSize: '18px', color: '#fff' }}>{beat.title}</h3>
                      <p style={{ margin: 0, color: '#a1a1aa', fontSize: '14px' }}>Productor: <strong>{beat.producer_name || 'Desconocido'}</strong> | {beat.bpm} BPM | Tonalidad: {beat.key || '--'}</p>
                      <div style={{ display: 'flex', gap: '5px', marginTop: '8px', flexWrap: 'wrap' }}>
                        {beat.tags && beat.tags.split(',').map((tag, i) => (<span key={i} style={{ background: '#27272a', color: '#d4d4d8', padding: '2px 8px', borderRadius: '4px', fontSize: '12px' }}>#{tag.trim()}</span>))}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      {beat.preview_url && (
                        <button onClick={() => playAudio(beat.id, beat.preview_url)} style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#27272a', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {playingId === beat.id ? (<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>) : (<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>)}
                        </button>
                      )}
                      <button onClick={() => onViewBeat(beat)} style={{ background: '#3f3f46', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>Ver</button>
                      <button onClick={() => handleBeatAction(beat, 'approved')} style={{ background: '#10b981', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>Aprobar</button>
                      <button onClick={() => handleBeatAction(beat, 'rejected')} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>Rechazar</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* VISTA: REPORTES */}
          {/* ======================================================== */}
          {activeTab === 'reports' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '20px' }}>
              {reports.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', background: '#1a1a1a', borderRadius: '12px', border: '1px solid #27272a' }}>
                  <p style={{ color: '#a1a1aa', fontSize: '16px' }}>No hay reportes pendientes.</p>
                </div>
              ) : (
                reports.map(report => (
                  <div key={report.id} style={{ background: '#1a1a1a', padding: '20px', borderRadius: '12px', border: '1px solid #27272a' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px', borderBottom: '1px solid #333', paddingBottom: '10px' }}>
                      <div>
                        <span style={{ color: '#ef4444', fontWeight: 'bold' }}>Motivo: {report.reason}</span>
                        <p style={{ margin: '5px 0 0 0', fontSize: '13px', color: '#a1a1aa' }}>Reportado por: <strong>{report.reporter?.username || 'Usuario'}</strong> | Fecha: {new Date(report.created_at).toLocaleDateString()}</p>
                      </div>
                      <button onClick={() => handleResolveReport(report.id)} style={{ background: '#333', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', height: 'fit-content' }}>Marcar Resuelto</button>
                    </div>
                    {report.beats ? (
                      <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                        <img src={report.beats.cover_url || 'https://via.placeholder.com/60'} alt="cover" style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '6px' }} />
                        <div style={{ flex: 1 }}>
                          <h4 style={{ margin: '0 0 5px 0', color: '#fff' }}>Beat Reportado: {report.beats.title}</h4>
                          <p style={{ margin: 0, color: '#a1a1aa', fontSize: '13px' }}>ID: {report.beats.id}</p>
                        </div>
                        <button onClick={() => onViewBeat(report.beats)} style={{ background: '#A855F7', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>Revisar Beat</button>
                        <button onClick={() => handleBeatAction(report.beats, 'rejected')} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>Eliminar Beat</button>
                      </div>
                    ) : (
                      <p style={{ color: '#a1a1aa', fontStyle: 'italic' }}>El beat reportado ya no existe o fue eliminado.</p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* VISTA: RETIROS (NUEVO) */}
          {/* ======================================================== */}
          {activeTab === 'withdrawals' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '20px' }}>
              {withdrawals.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', background: '#1a1a1a', borderRadius: '12px', border: '1px solid #27272a' }}>
                  <p style={{ color: '#a1a1aa', fontSize: '16px' }}>No hay solicitudes de retiro.</p>
                </div>
              ) : (
                withdrawals.map(w => (
                  <div key={w.id} style={{ background: '#1a1a1a', padding: '20px', borderRadius: '12px', border: `1px solid ${w.status === 'pending' ? '#A855F7' : '#27272a'}`, opacity: w.status !== 'pending' ? 0.7 : 1 }}>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '15px' }}>
                      
                      {/* Info del Usuario */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                        <img 
                          src={w.profiles?.avatar_url || `https://ui-avatars.com/api/?name=${w.profiles?.username || 'U'}&background=random`} 
                          alt="avatar" 
                          style={{ width: '50px', height: '50px', borderRadius: '50%', objectFit: 'cover' }} 
                        />
                        <div>
                          <h4 style={{ margin: '0 0 5px 0', color: '#fff', fontSize: '16px' }}>{w.profiles?.username || 'Usuario'}</h4>
                          <span style={{ fontSize: '13px', color: '#a1a1aa' }}>{new Date(w.created_at).toLocaleString()}</span>
                        </div>
                      </div>

                      {/* Monto */}
                      <div style={{ textAlign: 'right' }}>
                        <h3 style={{ margin: 0, color: '#00e676', fontSize: '20px' }}>{w.usdt_amount} USDT</h3>
                        <span style={{ fontSize: '12px', color: '#a855f7', fontWeight: 'bold' }}>-{w.cb_amount} CB</span>
                      </div>

                    </div>

                    <div style={{ background: '#09090b', padding: '15px', borderRadius: '8px', marginTop: '15px', display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center' }}>
                      <div>
                        <span style={{ display: 'block', fontSize: '11px', color: '#a1a1aa', marginBottom: '4px' }}>Red:</span>
                        <strong style={{ color: '#fff', fontSize: '14px' }}>{w.network}</strong>
                      </div>
                      <div style={{ flex: 1, minWidth: '250px' }}>
                        <span style={{ display: 'block', fontSize: '11px', color: '#a1a1aa', marginBottom: '4px' }}>Dirección de Wallet:</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <code style={{ color: '#fff', fontSize: '13px', wordBreak: 'break-all', background: '#18181b', padding: '5px 10px', borderRadius: '4px', flex: 1 }}>{w.wallet_address}</code>
                          <button onClick={() => { navigator.clipboard.writeText(w.wallet_address); showAlert("Dirección copiada", "Éxito"); }} style={{ background: 'transparent', border: 'none', color: '#A855F7', cursor: 'pointer' }} title="Copiar">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Footer con Acciones */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '15px' }}>
                      <div>
                        {w.status === 'completed' && <span style={{ color: '#00e676', fontWeight: 'bold', fontSize: '14px' }}>✓ Completado</span>}
                        {w.status === 'rejected' && <span style={{ color: '#ef4444', fontWeight: 'bold', fontSize: '14px' }}>✗ Rechazado</span>}
                        {w.status === 'pending' && <span style={{ color: '#A855F7', fontWeight: 'bold', fontSize: '14px' }}>⏳ Pendiente de pago</span>}
                        {w.tx_hash && <p style={{ margin: '5px 0 0 0', fontSize: '11px', color: '#a1a1aa', fontFamily: 'monospace' }}>TXID: {w.tx_hash}</p>}
                      </div>

                      {w.status === 'pending' && (
                        <div style={{ display: 'flex', gap: '10px' }}>
                          <button 
                            onClick={() => handleRejectWithdrawal(w)} 
                            disabled={processingWithdrawal === w.id}
                            style={{ background: 'transparent', color: '#ef4444', border: '1px solid #ef4444', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
                          >
                            Rechazar
                          </button>
                          <button 
                            onClick={() => setTxModal({ isOpen: true, withdrawalId: w.id, txHash: '' })} 
                            disabled={processingWithdrawal === w.id}
                            style={{ background: '#00e676', color: '#000', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
                          >
                            Marcar como Pagado
                          </button>
                        </div>
                      )}
                    </div>

                  </div>
                ))
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* VISTA: NOTIFICACIONES GLOBALES */}
          {/* ======================================================== */}
          {activeTab === 'broadcast' && (
            <div style={{ marginTop: '20px', background: '#1a1a1a', padding: '30px', borderRadius: '12px', border: '1px solid #27272a', maxWidth: '800px', margin: '20px auto 0 auto' }}>
              <h2 style={{ marginBottom: '10px', color: '#A855F7' }}>Enviar Notificación Global</h2>
              <p style={{ color: '#a1a1aa', marginBottom: '20px', fontSize: '14px' }}>Este mensaje aparecerá en la campana de todos los usuarios. Puedes incluir un título e imagen para que se vea más profesional.</p>
              
              <input type="text" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} placeholder="Título de la notificación (ej: Nueva actualización 🚀)" style={{ width: '100%', background: '#09090b', border: '1px solid #27272a', color: 'white', padding: '15px', borderRadius: '8px', outline: 'none', marginBottom: '15px', fontSize: '15px', fontFamily: 'inherit', fontWeight: 'bold' }} />
              <textarea value={broadcastMessage} onChange={(e) => setBroadcastMessage(e.target.value)} placeholder="Escribe el mensaje o descripción para todos los usuarios..." style={{ width: '100%', minHeight: '120px', background: '#09090b', border: '1px solid #27272a', color: 'white', padding: '15px', borderRadius: '8px', outline: 'none', marginBottom: '20px', resize: 'vertical', fontSize: '15px', fontFamily: 'inherit' }} />

              <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '15px' }}>
                <label style={{ background: '#27272a', color: 'white', padding: '10px 15px', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                  Subir Imagen
                  <input type="file" accept="image/*" onChange={handleImageChange} style={{ display: 'none' }} />
                </label>
                {imagePreview && (
                  <div style={{ position: 'relative' }}>
                    <img src={imagePreview} alt="Preview" style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '8px', border: '2px solid #A855F7' }} />
                    <button onClick={() => { setBroadcastImage(null); setImagePreview(null); }} style={{ position: 'absolute', top: '-8px', right: '-8px', background: '#ef4444', color: 'white', border: 'none', borderRadius: '50%', width: '20px', height: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}>×</button>
                  </div>
                )}
              </div>
              
              <button onClick={handleSendBroadcast} disabled={sendingBroadcast || !broadcastMessage.trim()} style={{ background: broadcastMessage.trim() ? '#A855F7' : '#333', color: 'white', border: 'none', padding: '12px 24px', borderRadius: '8px', fontWeight: 'bold', cursor: (sendingBroadcast || !broadcastMessage.trim()) ? 'not-allowed' : 'pointer', opacity: (sendingBroadcast || !broadcastMessage.trim()) ? 0.7 : 1, transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '10px' }}>
                {sendingBroadcast ? 'Enviando...' : 'Enviar a Todos los Usuarios'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}