import { supabase } from "./supabase.js";
import { isApproved } from "./devices.js";

async function requireApprovedUser() {
    const { data, error } = await supabase.auth.getUser();

    if (error) throw error;

    if (!data.user) {
        throw new Error("Authentication required.");
    }

    if (!(await isApproved())) {
        throw new Error("Session authorization required.");
    }

    return data.user;
}

export async function loadJournal() {
    const user = await requireApprovedUser();

    const { data, error } = await supabase
        .from("nutrition_journals")
        .select("journal")
        .eq("user_id", user.id)
        .maybeSingle();

    if (error) throw error;

    return data?.journal ?? {
        items: [],
        goals: {
            cal: 0,
            pro: 0
        }
    };
}

export async function saveJournal(journal) {
    const user = await requireApprovedUser();

    const { data, error } = await supabase
        .from("nutrition_journals")
        .upsert({
            user_id: user.id,
            journal: journal
        }, {
            onConflict: "user_id"
        })
        .select("user_id")
        .single();

    if (error) throw error;

    return data;
}