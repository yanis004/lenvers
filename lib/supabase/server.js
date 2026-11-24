import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabasePublicConfig, readEnv } from "../env";

function getPublicConfig() {
    const { url, anonKey } = getSupabasePublicConfig();
    if (!url || !anonKey) throw new Error("La configuration publique Supabase est manquante.");
    return { url, anonKey };
}

export async function createUserSupabaseClient() {
    const { url, anonKey } = getPublicConfig();
    const cookieStore = await cookies();

    return createServerClient(url, anonKey, {
        cookies: {
            getAll() {
                return cookieStore.getAll();
            },
            setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value, options }) => {
                    cookieStore.set(name, value, options);
                });
            }
        }
    });
}

export function createPublicSupabaseClient() {
    const { url, anonKey } = getPublicConfig();
    return createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
}

// Client serveur avec la clé service_role : contourne les règles RLS.
// Réservé aux tâches sans utilisateur connecté (cache football, génération planifiée).
export function createServiceSupabaseClient() {
    const url = readEnv("NEXT_PUBLIC_SUPABASE_URL");
    const serviceRoleKey = readEnv("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceRoleKey) {
        throw new Error("La configuration serveur Supabase (SUPABASE_SERVICE_ROLE_KEY) est manquante.");
    }
    return createClient(url, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
}

export const createFootballCacheClient = createServiceSupabaseClient;

export async function requireAdmin() {
    const supabase = await createUserSupabaseClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
        return { error: Response.json({ error: "Authentification requise." }, { status: 401 }) };
    }

    const { data: membership, error } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();
    if (error) {
        console.error("Impossible de vérifier le rôle administrateur Supabase.", error);
        return { error: Response.json({ error: "Vérification des droits impossible." }, { status: 503 }) };
    }
    if (!membership) {
        return { error: Response.json({ error: "Accès réservé à l’administration." }, { status: 403 }) };
    }
    return { supabase, user };
}

export function mapArticleRow(row) {
    return {
        slug: row.slug,
        categorie: row.category,
        categoryKey: row.category_key,
        categoryTitle: row.category_title || row.category,
        type: row.type,
        titre: row.title,
        desc: row.deck,
        image: row.image_url,
        alt: row.image_alt,
        date: row.published_at,
        dateISO: row.published_at,
        sections: row.sections,
        isFeatured: row.is_featured,
        isPublished: row.is_published,
        sortOrder: row.sort_order,
        imageCredit: row.image_credit || null,
        sourceUrl: row.source_url || null,
        sourceName: row.source_name || null,
        generatedBy: row.generated_by || null,
        author: row.author || null,
        editedAt: row.edited_at || null,
        scheduledAt: row.scheduled_at || null,
        updatedAt: row.updated_at || null
    };
}

export function mapCategoryRow(row) {
    return {
        titre: row.title,
        sousMenu: row.sub_menu,
        citation: row.citation,
        signature: row.signature,
        image: row.image_url,
        reperes: {
            titre: row.repere_title,
            desc: row.repere_desc,
            liens: row.repere_links
        }
    };
}
