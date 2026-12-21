import { supabase } from "./supabase.js";

export async function requestDevice(label = "Browser") {
    const { data, error } = await supabase.rpc(
        "request_device",
        { device_label: label }
    );

    if (error) throw error;
    return data;
}

export async function isApproved() {
    const { data, error } =
        await supabase.rpc("is_approved");

    if (error) throw error;
    return data === true;
}

export async function listDevices() {
    const { data, error } =
        await supabase.rpc("list_devices");

    if (error) throw error;
    return data;
}

export async function approveDevice(sessionId) {
    const { error } = await supabase.rpc(
        "decide_device",
        {
            target: sessionId,
            allow_access: true
        }
    );

    if (error) throw error;
}

export async function revokeDevice(sessionId) {
    const { error } = await supabase.rpc(
        "decide_device",
        {
            target: sessionId,
            allow_access: false
        }
    );

    if (error) throw error;
}