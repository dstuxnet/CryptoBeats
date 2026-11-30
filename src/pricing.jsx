import { useState } from 'react';
import './pricing.css';
import { supabase } from './supabaseClient'; // Asegúrate de que esta ruta sea correcta

export default function Pricing({ onBack, onGoToMyBeats }) {
  const [isYearly, setIsYearly] = useState(true);
  const [loadingPlan, setLoadingPlan] = useState(null); // Para saber qué botón está cargando

  const plans = [
    {
      id: 'basico',
      name: 'Básico',
      priceMonth: 0,
      priceYear: 0,
      features: ['2 subidas de beats', '100 MB por beat'],
      color: '#52525b',
      badge: null,
      popular: false,
      btnStyle: 'default'
    },
    {
      id: 'inicial',
      name: 'Inicial',
      priceMonth: 2,
      priceYear: 1,
      features: ['5 subidas de beats', '200 MB por beat', 'Links acortados', '1 Promoción', 'Crear cupones'],
      color: '#8b5cf6',
      badge: 'Recomendado',
      badgeTextColor: '#fff',
      popular: true,
      btnStyle: 'solid'
    },
    {
      id: 'premium',
      name: 'Premium',
      priceMonth: 5,
      priceYear: 3,
      features: ['8 subidas de beats', '300 MB por beat', 'Links acortados', '2 Promociones', 'Métricas avanzadas', 'Notificar lanzamientos', 'Crear cupones'],
      color: '#06b6d4',
      badge: 'MEJOR VALOR',
      badgeTextColor: '#000',
      popular: false,
      btnStyle: 'solid-dark'
    },
    {
      id: 'ultimate',
      name: 'Últimate',
      priceMonth: 7,
      priceYear: 5,
      features: ['Subidas ILIMITADAS', '600 MB por beat', 'Links acortados', '4 Promociones', '4 Notificaciones por beat', 'Crear cupones', 'Subdominio personalizado'],
      color: '#f59e0b',
      badge: 'MÁXIMO RENDIMIENTO',
      badgeTextColor: '#000',
      popular: false,
      btnStyle: 'outline'
    }
  ];

  // --- LÓGICA DE PAGO ---
  const handleSubscribe = async (planId) => {
    if (planId === 'basico') {
      onGoToMyBeats();
      return;
    }

    try {
      setLoadingPlan(planId); // Activa el "Cargando" en el botón

      // Llamamos a la Edge Function de Supabase
      const { data, error } = await supabase.functions.invoke('create-plan-invoice', {
        body: { 
          plan_id: planId, 
          is_yearly: isYearly 
        }
      });

      if (error) throw error;

      // Si hay URL de pago, redirigimos a NOWPayments
      if (data && data.invoice_url) {
        window.location.href = data.invoice_url;
      } else {
        throw new Error("No se recibió la URL de pago");
      }

    } catch (error) {
      console.error("Error al iniciar el pago:", error);
      
      let errorMsg = "Hubo un problema al conectar con la pasarela. Intenta de nuevo.";
      
      // Intentamos leer el mensaje personalizado que devuelve nuestra Edge Function
      // (Supabase guarda la respuesta del error en error.context)
      if (error.context) {
        try {
          const errorBody = await error.context.json();
          if (errorBody && errorBody.error) {
             errorMsg = errorBody.error;
          }
        } catch (e) {
           // Si falla la lectura, se queda el mensaje por defecto
        }
      } else if (error.message && error.message !== 'Edge Function returned a non-2xx status code') {
         errorMsg = error.message;
      }

      alert(errorMsg);
    } finally {
      setLoadingPlan(null); // Quita el "Cargando" si falla
    }
  };

  return (
    <div className="pricing-page">
      <header className="pricing-header">
        <button className="back-btn" onClick={onBack}>← Volver al inicio</button>
        <h1>Elige tu camino al éxito</h1>
        <p>Vende tus beats con comisiones mínimas y herramientas profesionales.</p>
        
        <div className="billing-toggle">
          <button className={!isYearly ? 'active' : ''} onClick={() => setIsYearly(false)}>Mensual</button>
          <button className={isYearly ? 'active' : ''} onClick={() => setIsYearly(true)}>
            Anual <span className="pricing-toggle-badge">Ahorra hasta el 50%</span>
          </button>
        </div>
      </header>

      <div className="plans-grid">
        {plans.map((plan) => (
          <div 
            className={`plan-card ${plan.id}`} 
            key={plan.id} 
            style={{ 
              '--theme-color': plan.color,
              '--badge-text': plan.badgeTextColor || '#fff'
            }}
          >
            {plan.badge && (
              <div className="popular-badge" style={{ backgroundColor: plan.color }}>
                {plan.badge}
              </div>
            )}
            
            <h2>{plan.name}</h2>
            <div className="plan-price">
              <span className="currency">USD</span>
              <span className="amount">${isYearly ? plan.priceYear : plan.priceMonth}</span>
              <span className="period">/mes</span>
            </div>
            <p className="billing-info">
              {isYearly 
                ? (plan.priceYear === 0 ? 'Gratis para siempre' : `Facturado $${plan.priceYear * 12} USD al año`)
                : 'Facturado mes a mes'}
            </p>
            
            <button 
              className={`plan-btn ${plan.btnStyle}`}
              disabled={loadingPlan === plan.id}
              onClick={() => handleSubscribe(plan.id)}
            >
              {loadingPlan === plan.id 
                ? 'Cargando...' 
                : (plan.priceMonth === 0 ? 'Empezar gratis' : 'Suscribirse')}
            </button>

            <ul className="plan-features">
              {plan.features.map((feature, index) => (
                <li key={index}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={plan.color === '#52525b' ? '#a1a1aa' : plan.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="comparison-section">
        <h2>Comparar características</h2>
        <div className="table-container">
          <table className="comparison-table">
            <thead>
              <tr>
                <th>Características</th>
                <th>Básico</th>
                <th>Inicial</th>
                <th>Premium</th>
                <th>Últimate</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Subidas de beats</td><td>2</td><td>5</td><td>8</td><td><strong>Ilimitadas</strong></td></tr>
              <tr><td>Tamaño máx. por beat</td><td>100 MB</td><td>200 MB</td><td>300 MB</td><td><strong>600 MB</strong></td></tr>
              <tr><td>Links acortados</td><td>❌</td><td>✅</td><td>✅</td><td>✅</td></tr>
              <tr><td>Crear cupones y descuentos</td><td>❌</td><td>✅</td><td>✅</td><td>✅</td></tr>
              <tr><td>Promociones destacadas</td><td>0</td><td>1</td><td>2</td><td><strong>4</strong></td></tr>
              <tr><td>Notificaciones masivas</td><td>❌</td><td>❌</td><td><strong>1</strong></td><td><strong>4</strong></td></tr>
              <tr><td>Métricas avanzadas</td><td>❌</td><td>❌</td><td>❌</td><td>✅</td></tr>
              <tr><td>Subdominio personalizado</td><td>❌</td><td>❌</td><td>❌</td><td><strong>✅</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}