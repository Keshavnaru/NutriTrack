import { supabase } from "./supabase.js";

export async function register(email, password) {
    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            emailRedirectTo: new URL(
                "./login.html",
                window.location.href
            ).href
        }
    });

    if (error) throw error;
    return data;
}

export async function login(email, password) {
    const { data, error } =
        await supabase.auth.signInWithPassword({
            email,
            password
        });

    if (error) throw error;
    return data;
}

export async function logout() {
    const { error } = await supabase.auth.signOut({
        scope: "local"
    });

    if (error) throw error;
}

export async function getSession() {
    const { data, error } =
        await supabase.auth.getSession();

    if (error) throw error;
    return data.session;
}

export async function requestPasswordReset(email) {
    const { error } =
        await supabase.auth.resetPasswordForEmail(email);

    if (error) throw error;
}

export async function updatePassword(password) {
    const { error } =
        await supabase.auth.updateUser({ password });

    if (error) throw error;
}