import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import './Plan.css';

export default function Plan({ onGoToPricing, onBack }) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [canceling, setCanceling] = useState(false);
  
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  useEffect(() => {
    const fetchPlan = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('plan, plan_expires_at')
        .eq('id', user.id)
        .single();

      if (!error && data) {
        setProfile(data);
      }
      setLoading(false);
    };

    fetchPlan();
  }, []);

  useEffect(() => {
    if (toast.show) {
      const timer = setTimeout(() => {
        setToast(prev => ({ ...prev, show: false }));
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [toast.show]);

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
  };

  const handleOpenCancel = () => {
    setShowCancelModal(true); 
  };

  const executeCancelPlan = async () => {
    setCanceling(true); 
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await supabase
        .from('profiles')
        .update({ plan: 'basico', plan_expires_at: null })
        .eq('id', user.id);

      if (error) throw error;

      await new Promise(resolve => setTimeout(resolve, 1000));

      setProfile({ plan: 'basico', plan_expires_at: null });
      setShowCancelModal(false); 
      showToast('Tu plan ha sido cancelado correctamente.', 'success');
    } catch (error) {
      console.error('Error al cancelar el plan:', error);
      showToast('Hubo un error al cancelar. Intenta de nuevo.', 'error');
      setShowCancelModal(false); 
    } finally {
      setCanceling(false);
    }
  };

  if (loading) {
    return (
      <div className="plan-loader">
        <div className="spinner"></div>
        <p>Cargando tu suscripción...</p>
      </div>
    );
  }

  const isPlanActive = profile?.plan !== 'basico' && profile?.plan_expires_at && new Date(profile.plan_expires_at) > new Date();
  
  const formatDate = (dateString) => {
    if (!dateString) return '';
    return new Date(dateString).toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const planDetails = {
    inicial: { name: 'Inicial', icon: '🟣', color: '#8b5cf6' },
    premium: { name: 'Premium', icon: '🔵', color: '#06b6d4' },
    ultimate: { name: 'Últimate', icon: '🟡', color: '#f59e0b' }
  };

  const activePlan = planDetails[profile?.plan] || planDetails.inicial;

  return (
    <div className="plan-page">
      <div className="plan-back-container">
        <button className="plan-back-btn" onClick={onBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
          Volver
        </button>
      </div>

      <div className="plan-header">
        <h1>Mi Suscripción</h1>
        <p>Administra tu plan actual en CryptoBeats</p>
      </div>

      {/* CLASE CAMBIADA A subscription-card PARA EVITAR CONFLICTOS CSS */}
      <div className={`subscription-card ${isPlanActive ? 'active-plan' : 'basic-plan'}`}>
        
        {isPlanActive ? (
          <div className="plan-content-active">
            <div className="plan-icon-wrapper" style={{ background: `radial-gradient(circle, ${activePlan.color}33, transparent)` }}>
              <span className="plan-icon">{activePlan.icon}</span>
            </div>
            
            <h2 className="plan-name" style={{ color: activePlan.color }}>
              Plan {activePlan.name}
            </h2>
            
            <div className="plan-status-badge">
              <span className="status-dot"></span>
              Activo
            </div>
            
            <div className="plan-date-box">
              <p className="date-label">Válido hasta el:</p>
              <p className="date-value">{formatDate(profile.plan_expires_at)}</p>
            </div>

            <button 
              onClick={handleOpenCancel}
              disabled={canceling}
              className="plan-cancel-btn"
            >
              Cancelar Suscripción
            </button>
            <p className="plan-disclaimer">
              * No se realizan reembolsos por cancelación anticipada.
            </p>
          </div>
        ) : (
          <div className="plan-content-basic">
            <div className="plan-icon-wrapper-basic">
              <span className="plan-icon">📦</span>
            </div>
            
            <h2 className="plan-name">Plan Básico</h2>
            <p className="plan-desc">
              Actualmente estás usando el plan gratuito. Mejora tu cuenta para desbloquear todas las herramientas.
            </p>

            <button 
              onClick={onGoToPricing}
              className="plan-upgrade-btn"
            >
              Mejorar a un plan de pago
            </button>
          </div>
        )}
      </div>

      {/* MODAL DE DOBLE CONFIRMACIÓN */}
      {showCancelModal && (
        <div className="custom-modal-overlay">
          <div className="custom-modal-content">
            <div className="modal-icon-warning">⚠️</div>
            <h3>¿Cancelar suscripción?</h3>
            <p>Estás a punto de perder todos los beneficios de tu plan <strong>{activePlan.name}</strong>. Esta acción no se puede deshacer y no genera reembolsos.</p>
            <div className="modal-actions">
              <button className="btn-modal-keep" onClick={() => setShowCancelModal(false)} disabled={canceling}>
                Mantener Plan
              </button>
              <button className="btn-modal-confirm" onClick={executeCancelPlan} disabled={canceling}>
                {canceling ? 'Cancelando...' : 'Sí, Cancelar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toast.show && (
        <div key={toast.message + toast.show} className={`custom-toast ${toast.type}`}>
          <span style={{ flex: 1, zIndex: 2 }}>{toast.type === 'success' ? '✅' : '❌'} {toast.message}</span>
          <button className="toast-close-btn" style={{ zIndex: 2 }} onClick={() => setToast(prev => ({ ...prev, show: false }))}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}