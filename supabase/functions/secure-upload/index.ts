import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    )
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser()
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('plan')
      .eq('id', user.id)
      .single()

    if (!profile) {
      return new Response(JSON.stringify({ error: 'Perfil no encontrado' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    const planLimits = {
      basico: { maxSizeMB: 100 },
      inicial: { maxSizeMB: 200 },
      premium: { maxSizeMB: 300 },
      ultimate: { maxSizeMB: 600 }
    }
    const limits = planLimits[profile.plan] || planLimits['basico']

    const { fileSizeMB } = await req.json()

    if (fileSizeMB > limits.maxSizeMB) {
      return new Response(JSON.stringify({ error: `Tu plan ${profile.plan} permite máximo ${limits.maxSizeMB}MB.` }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    // Si todo está bien, devolvemos un OK. El frontend procederá a subir a Sia.
    return new Response(JSON.stringify({ message: 'Autorizado para subir', maxSize: limits.maxSizeMB }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})