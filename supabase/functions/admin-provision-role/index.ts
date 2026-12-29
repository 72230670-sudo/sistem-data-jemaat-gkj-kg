// @ts-nocheck
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const ALLOWED_ROLES = new Set(['jemaat', 'admin_wilayah', 'super_admin']);

function jsonResponse(payload: Record<string, unknown>, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
        const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
        const serviceKey =
            Deno.env.get('ADMIN_SERVICE_ROLE_KEY') ??
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
            '';
        const authHeader = req.headers.get('Authorization') ?? '';

        if (!supabaseUrl || !anonKey || !serviceKey) {
            return jsonResponse({ ok: false, error: 'Missing Supabase function environment variables' }, 500);
        }

        if (!authHeader.toLowerCase().startsWith('bearer ')) {
            return jsonResponse({ ok: false, error: 'Missing Bearer token' }, 401);
        }

        const userClient = createClient(supabaseUrl, anonKey, {
            global: { headers: { Authorization: authHeader } },
        });

        const { data: callerData, error: callerErr } = await userClient.auth.getUser();
        if (callerErr || !callerData?.user) {
            return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }

        const adminClient = createClient(supabaseUrl, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        const { data: callerProfile, error: callerProfErr } = await adminClient
            .from('profiles')
            .select('id, email, role, is_active')
            .eq('id', callerData.user.id)
            .maybeSingle();

        if (callerProfErr || !callerProfile) {
            console.error('admin-provision-role caller profile lookup failed:', {
                callerId: callerData.user.id,
                callerEmail: callerData.user.email,
                error: callerProfErr,
            });
            return jsonResponse({ ok: false, error: 'Caller profile not found' }, 403);
        }

        const callerRole = String(callerProfile.role || '').trim().toLowerCase();
        const callerActive = callerProfile.is_active !== false;

        if (callerRole !== 'super_admin' || !callerActive) {
            return jsonResponse({ ok: false, error: 'Forbidden: SUPER_ADMIN only' }, 403);
        }

        const body = await req.json();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const rawRole = String(body.role || 'jemaat').trim().toLowerCase();
        const role = ALLOWED_ROLES.has(rawRole) ? rawRole : 'jemaat';
        const namaLengkap = String(body.nama_lengkap || body.full_name || email).trim();
        const nik = body.nik ? String(body.nik).trim() : null;
        const idWil = body.id_wil !== null && body.id_wil !== undefined && body.id_wil !== ''
            ? Number(body.id_wil)
            : null;
        const normalizedIdWil = Number.isFinite(idWil) ? idWil : null;

        if (!email || !email.includes('@')) {
            return jsonResponse({ ok: false, error: 'Valid email is required' }, 400);
        }
        if (password.length < 8) {
            return jsonResponse({ ok: false, error: 'Initial password must be at least 8 characters' }, 400);
        }
        if (role === 'admin_wilayah' && normalizedIdWil === null) {
            return jsonResponse({ ok: false, error: 'id_wil is required for admin_wilayah' }, 400);
        }

        const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: {
                nama_lengkap: namaLengkap,
                full_name: namaLengkap,
                nik,
                id_wil: normalizedIdWil,
            },
        });
        if (createErr) throw createErr;

        const userId = created.user.id;

        const { error: profErr } = await adminClient
            .from('profiles')
            .upsert(
                {
                    id: userId,
                    email,
                    nama_lengkap: namaLengkap,
                    role,
                    is_active: true,
                    nik,
                    id_wil: normalizedIdWil,
                    must_change_password: Boolean(body.must_change_password),
                },
                { onConflict: 'id' }
            );
        if (profErr) throw profErr;

        const { error: usersErr } = await adminClient
            .from('users')
            .upsert(
                {
                    id_user: userId,
                    email,
                    role,
                },
                { onConflict: 'id_user' }
            );
        if (usersErr) throw usersErr;

        return jsonResponse({ ok: true, user_id: userId, role, id_wil: normalizedIdWil }, 200);
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Provision failed';
        return jsonResponse({ ok: false, error: message }, 400);
    }
});
