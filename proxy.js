import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { getSupabasePublicConfig } from "./lib/env";

export async function proxy(request) {
    const { pathname } = request.nextUrl;
    const loginPath = "/adminlogin";

    // Accueil et rubriques : servis déjà remplis avec les données du site (affichage immédiat).
    if (pathname === "/legacy/index.html" || pathname === "/legacy/rubrique.html") {
        // Gabarit d'origine demandé par le serveur (« shell=1 ») : servi tel quel, sans contrôle d'accès.
        if (request.nextUrl.searchParams.has("shell")) return NextResponse.next();
        // Nom de page dans le chemin : la réécriture garde les paramètres d'origine (?cat=…).
        const target = new URL(`/api/page/${pathname.endsWith("index.html") ? "index" : "rubrique"}`, request.url);
        target.search = request.nextUrl.search;
        return NextResponse.rewrite(target);
    }

    // Page article : servie avec ses balises de partage et de référencement (titre, photo, résumé).
    // Réécriture interne, l'adresse affichée reste la même. « shell=1 » donne la page statique d'origine.
    if (pathname === "/legacy/article.html") {
        const slug = request.nextUrl.searchParams.get("slug");
        if (!slug || request.nextUrl.searchParams.has("shell") || request.nextUrl.searchParams.has("preview")) {
            return NextResponse.next();
        }
        const target = new URL("/api/article-page", request.url);
        target.searchParams.set("slug", slug);
        return NextResponse.rewrite(target);
    }

    if (pathname === "/adminlogin.html" || pathname === "/legacy/adminlogin.html") {
        const loginUrl = new URL(loginPath, request.url);
        loginUrl.searchParams.set("next", "admin");
        return NextResponse.redirect(loginUrl);
    }

    if (pathname === "/admin.html" || pathname === "/legacy/admin.html") {
        return NextResponse.redirect(new URL("/admin", request.url));
    }

    if (pathname === "/legacy/admin-content.html" &&
        request.nextUrl.searchParams.get("embedded") !== "1") {
        return NextResponse.redirect(new URL("/admin", request.url));
    }

    const { url, anonKey } = getSupabasePublicConfig();
    if (!url || !anonKey) {
        return new NextResponse("Configuration Supabase manquante.", { status: 503 });
    }

    let response = NextResponse.next({ request });
    const supabase = createServerClient(url, anonKey, {
        cookies: {
            getAll() {
                return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
                response = NextResponse.next({ request });
                cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
            }
        }
    });

    const { data: { user }, error } = await supabase.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError") {
        console.error("Échec de vérification de la session Supabase.", error);
    }

    if (!user) {
        const loginUrl = new URL(loginPath, request.url);
        loginUrl.searchParams.set("next", "admin");
        return NextResponse.redirect(loginUrl);
    }

    const { data: membership, error: roleError } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();
    if (roleError) {
        console.error("Échec de vérification du rôle administrateur Supabase.", roleError);
        return new NextResponse("Impossible de vérifier les droits d’administration.", { status: 503 });
    }
    if (!membership) {
        const loginUrl = new URL(loginPath, request.url);
        loginUrl.searchParams.set("reason", "not-admin");
        return NextResponse.redirect(loginUrl);
    }

    return response;
}

export const config = {
    matcher: [
        "/legacy/article.html",
        "/legacy/index.html",
        "/legacy/rubrique.html",
        "/admin/:path*",
        "/admin.html",
        "/adminlogin.html",
        "/legacy/admin-content.html",
        "/legacy/admin.html",
        "/legacy/adminlogin.html"
    ]
};
