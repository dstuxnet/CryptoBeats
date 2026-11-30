import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import './CB.css';

export default function CB({ session, onBack }) {
  const [cbBalance, setCbBalance] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  
  // Estado para el paquete personalizado
  const [customCb, setCustomCb] = useState('');

  // --- ESTADOS PARA RETIRO ---
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawUsdt, setWithdrawUsdt] = useState('');
  
  // CAMBIO 1: Ahora por defecto la red es Polygon
  const [withdrawNetwork, setWithdrawNetwork] = useState('Polygon'); 
  
  const [withdrawAddress, setWithdrawAddress] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');

  // Valor del CB en el mercado (para mostrar el saldo)
  const CB_VALUE_USD = 0.10; 
  
  // Tasa de compra: $1 USD = 7 CB
  const BUY_RATE = 7; 

  // Paquetes predefinidos
  const packages = [
    { usdt: 10, cb: 70, popular: false },
    { usdt: 25, cb: 175, popular: false },
    { usdt: 50, cb: 350, popular: true },
    { usdt: 100, cb: 700, popular: false },
    { usdt: 250, cb: 1750, popular: false },
  ];

  // Calcular el costo del personalizado (CB / 7)
  const customUsdt = customCb && Number(customCb) > 0 
    ? (Number(customCb) / BUY_RATE).toFixed(2) 
    : '0.00';

  // Equivalente en USD del saldo actual (CB * 0.10)
  const balanceInUsd = (Number(cbBalance) * CB_VALUE_USD).toFixed(2);

  useEffect(() => {
    if (!session) return;
    const fetchBalance = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('cb_balance')
        .eq('id', session.user.id)
        .single();
      if (data) setCbBalance(data.cb_balance || 0);
    };
    fetchBalance();

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('pago') === 'exitoso') {
      setMessage({ type: 'success', text: '¡Pago procesado! Tu saldo se actualizará en unos momentos.' });
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (urlParams.get('pago') === 'cancelado') {
      setMessage({ type: 'error', text: 'El pago fue cancelado.' });
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [session]);

  // Función de compra (NOWPayments)
  const handleBuy = async (usdtAmount, cbAmount) => {
    if (!session) return alert("Debes iniciar sesión para comprar CB.");
    if (cbAmount <= 0) return alert("La cantidad de CB debe ser mayor a 0.");

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const { data, error } = await supabase.functions.invoke('create-plan-invoice', {
        body: { type: 'cb', usdAmount: usdtAmount, cbAmount: cbAmount },
      });

      if (error) throw error;
      
      if (data?.invoice_url) {
        window.location.href = data.invoice_url;
      } else {
        throw new Error("No se recibió la URL de pago.");
      }
    } catch (error) {
      console.error("Error al procesar la compra:", error);
      setMessage({ type: 'error', text: error.message || 'Hubo un error. Intenta de nuevo.' });
      setLoading(false);
    }
  };

  const handleCustomBuy = () => {
    const cbAmount = Number(customCb);
    if (cbAmount > 0) handleBuy(customUsdt, cbAmount);
  };

  // --- LÓGICA DE RETIRO ---
  const handleWithdrawRequest = async (e) => {
    e.preventDefault();
    setWithdrawError('');

    const usdtAmount = Number(withdrawUsdt);
    if (isNaN(usdtAmount) || usdtAmount < 10) {
      return setWithdrawError("El monto mínimo de retiro es de $10 USDT.");
    }

    // Convertir USDT a CB para descontar de la base de datos
    const cbToDeduct = usdtAmount / CB_VALUE_USD;
    
    if (cbToDeduct > cbBalance) {
      return setWithdrawError("No tienes saldo suficiente para retirar este monto.");
    }

    const cleanAddress = withdrawAddress.trim();

    // CAMBIO 2: Validación ESTRICTA solo para Polygon (0x... y 42 caracteres)
    if (!cleanAddress.startsWith('0x') || cleanAddress.length !== 42) {
      return setWithdrawError("Dirección inválida. Debes usar una dirección de Polygon (debe empezar con '0x' y tener 42 caracteres).");
    }

    setWithdrawLoading(true);

    try {
      // Llamamos a la función RPC que crea la solicitud y descuenta el saldo atómicamente
      const { error } = await supabase.rpc('request_withdrawal', {
        p_user_id: session.user.id,
        p_cb_amount: cbToDeduct,
        p_usdt_amount: usdtAmount,
        p_network: withdrawNetwork, // Será 'Polygon'
        p_wallet_address: cleanAddress
      });

      if (error) throw error;

      // Actualizamos el saldo en la interfaz
      setCbBalance(prev => prev - cbToDeduct);
      setMessage({ type: 'success', text: '¡Solicitud de retiro enviada! El equipo procesará tu pago en un máximo de 24 horas.' });
      
      // Limpiamos el formulario y cerramos el modal
      setShowWithdrawModal(false);
      setWithdrawUsdt('');
      setWithdrawAddress('');
      
    } catch (error) {
      console.error("Error al retirar:", error);
      setWithdrawError(error.message || "Hubo un error al procesar tu retiro.");
    } finally {
      setWithdrawLoading(false);
    }
  };

  return (
    <div className="cb-page">
      
      {/* Header */}
      <div className="cb-header">
        <button onClick={onBack} className="cb-back-btn">← Volver</button>
        <h1 className="cb-title">Tienda de CryptoBeats (CB)</h1>
      </div>

      {/* Tarjeta de Saldo (Con Botón de Retiro Morado) */}
      <div className="cb-balance-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
        <div className="cb-balance-info">
          <p className="cb-balance-label">Tu saldo actual:</p>
          <h2 className="cb-balance-value">
            {cbBalance.toLocaleString()} CB 
            <span style={{ fontSize: '16px', color: '#a1a1aa', fontWeight: 'normal', marginLeft: '10px' }}>
              (${balanceInUsd} USD)
            </span>
          </h2>
        </div>
        
        {/* BOTÓN PARA ABRIR EL MODAL DE RETIRO */}
        <button 
          onClick={() => setShowWithdrawModal(true)}
          style={{
            background: 'transparent',
            border: '2px solid #A855F7',
            color: '#A855F7',
            padding: '10px 20px',
            borderRadius: '8px',
            fontWeight: 'bold',
            cursor: 'pointer',
            transition: 'all 0.2s',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(168, 85, 247, 0.1)' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
          Retirar a Wallet
        </button>
      </div>

      {/* Mensajes */}
      {message.text && (
        <div className={`cb-message ${message.type}`} style={{ padding: '15px', borderRadius: '8px', marginBottom: '20px', background: message.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0, 230, 118, 0.1)', color: message.type === 'error' ? '#ef4444' : '#00e676', border: `1px solid ${message.type === 'error' ? '#ef4444' : '#00e676'}` }}>
          {message.text}
        </div>
      )}

      {/* Grid de Paquetes */}
      <div className="cb-packages-grid">
        {packages.map((pkg, index) => (
          <div key={index} className={`cb-package-card ${pkg.popular ? 'popular' : ''}`}>
            {pkg.popular && <span className="cb-popular-badge">MÁS POPULAR</span>}
            <div>
              <h3 className="cb-package-title">Paquete</h3>
              <div className="cb-package-amount">{pkg.cb} CB</div>
            </div>
            <button 
              onClick={() => handleBuy(pkg.usdt, pkg.cb)}
              disabled={loading}
              className={`cb-buy-btn ${loading ? 'loading' : ''}`}
            >
              {loading ? 'Cargando...' : `Comprar por $${pkg.usdt} USDT`}
            </button>
          </div>
        ))}

        {/* TARJETA PERSONALIZADA */}
        <div className="cb-package-card custom-card">
          <h3 className="cb-package-title">Personalizado</h3>
          <div className="custom-input-wrapper">
            <input 
              type="number" 
              placeholder="Ej. 1000" 
              value={customCb}
              onChange={(e) => setCustomCb(e.target.value)}
              min="1"
            />
            <span>CB</span>
          </div>
          <p className="custom-price">Costo: <strong>${customUsdt} USDT</strong></p>
          <button 
            onClick={handleCustomBuy}
            disabled={loading || !customCb}
            className={`cb-buy-btn ${loading ? 'loading' : ''}`}
          >
            {loading ? 'Cargando...' : 'Comprar'}
          </button>
        </div>
      </div>

      <div className="cb-footer-info">
        <p>Las monedas CB son ficticias y se utilizan dentro de la plataforma CryptoBeats para comprar beats, promociones y servicios exclusivos.</p>
      </div>

      {/* MODAL DE RETIRO FLOTANTE */}
      {showWithdrawModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
          <div style={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: '16px', width: '100%', maxWidth: '450px', padding: '25px', color: '#fff', boxShadow: '0 10px 40px rgba(0,0,0,0.5)' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ margin: 0, fontSize: '20px', color: '#A855F7' }}>Retirar Fondos</h2>
              <button onClick={() => setShowWithdrawModal(false)} style={{ background: 'transparent', border: 'none', color: '#a1a1aa', fontSize: '24px', cursor: 'pointer' }}>×</button>
            </div>

            <p style={{ color: '#a1a1aa', fontSize: '14px', marginBottom: '20px', lineHeight: '1.4' }}>
              Retira tus ganancias a tu billetera de criptomonedas. El monto mínimo es de <strong>$10.00 USDT</strong>. <br/>
              <span style={{ color: '#A855F7', fontWeight: 'bold' }}>CryptoBeats cubre la comisión de red.</span>
            </p>

            <form onSubmit={handleWithdrawRequest} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              
              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px', color: '#d4d4d8' }}>Monto a retirar (USDT)</label>
                <input 
                  type="number" 
                  step="0.01"
                  min="10"
                  placeholder="Ej. 10.00" 
                  value={withdrawUsdt}
                  onChange={(e) => setWithdrawUsdt(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #3f3f46', background: '#121212', color: '#fff', outline: 'none' }}
                  required
                />
                {withdrawUsdt && Number(withdrawUsdt) > 0 && (
                  <span style={{ fontSize: '12px', color: '#a1a1aa', marginTop: '5px', display: 'block' }}>
                    Se descontarán <strong>{(Number(withdrawUsdt) / CB_VALUE_USD).toLocaleString()} CB</strong> de tu saldo.
                  </span>
                )}
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px', color: '#d4d4d8' }}>Red de Retiro</label>
                {/* CAMBIO 3: Select bloqueado solo con Polygon */}
                <select 
                  value={withdrawNetwork}
                  disabled
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #3f3f46', background: '#121212', color: '#a1a1aa', outline: 'none', cursor: 'not-allowed' }}
                >
                  <option value="Polygon">USDT (Red Polygon)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px', color: '#d4d4d8' }}>Dirección de Wallet (Polygon)</label>
                <input 
                  type="text" 
                  placeholder="0x..." 
                  value={withdrawAddress}
                  onChange={(e) => setWithdrawAddress(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #3f3f46', background: '#121212', color: '#fff', outline: 'none', fontFamily: 'monospace' }}
                  required
                />
                <span style={{ fontSize: '11px', color: '#ef4444', marginTop: '5px', display: 'block' }}>
                  * La dirección debe empezar con "0x" y tener 42 caracteres. Usa MetaMask o Trust Wallet configurada en la red Polygon.
                </span>
              </div>

              {withdrawError && (
                <div style={{ padding: '10px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '8px', fontSize: '13px', border: '1px solid #ef4444' }}>
                  {withdrawError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button 
                  type="button" 
                  onClick={() => setShowWithdrawModal(false)}
                  style={{ flex: 1, padding: '12px', borderRadius: '8px', border: 'none', background: '#27272a', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  disabled={withdrawLoading}
                  style={{ flex: 1, padding: '12px', borderRadius: '8px', border: 'none', background: '#A855F7', color: '#fff', fontWeight: 'bold', cursor: withdrawLoading ? 'wait' : 'pointer', opacity: withdrawLoading ? 0.7 : 1 }}
                >
                  {withdrawLoading ? 'Procesando...' : 'Solicitar Retiro'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}