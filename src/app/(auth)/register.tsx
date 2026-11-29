import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../_layout";
import { triggerHaptic } from "@/services/haptics";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";

export default function RegisterScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { register } = useAuth();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const handleRegister = async () => {
    if (!acceptedTerms) {
      await triggerHaptic("error");
      setError("Bitte akzeptiere die Nutzungsbedingungen und die Datenschutzerklärung.");
      return;
    }

    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      await triggerHaptic("error");
      setError("Bitte fülle alle Felder aus!");
      return;
    }

    if (password !== confirmPassword) {
      await triggerHaptic("error");
      setError("Die Passwörter stimmen nicht überein!");
      return;
    }

    // Must match the server's minimum (LIMITS.password in api/src/validation.ts) —
    // otherwise the client waves a password through that the server rejects.
    if (password.length < 8) {
      await triggerHaptic("error");
      setError("Das Passwort muss mindestens 8 Zeichen lang sein!");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await triggerHaptic("success");

      // 10-second timeout race condition for slow network / backend cold start
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error("Zeitüberschreitung beim Server-Kaltstart (10s). Bitte versuche es erneut."));
        }, 10000);
      });

      await Promise.race([register(username.trim(), email.trim(), password), timeoutPromise]);
    } catch (e: unknown) {
      await triggerHaptic("error");
      const errorMsg = e instanceof Error ? e.message : "Registrierung fehlgeschlagen.";
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-bg"
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View className="flex-1 justify-center px-6 py-12">
          
          {/* Logo / Title */}
          <View className="items-center mb-8">
            <View className="bg-gradient-to-tr from-cyan-400 to-fuchsia-500 p-3.5 rounded-3xl mb-3 shadow-lg">
              <Ionicons name="beer" size={36} color={c.content} />
            </View>
            <Text className="text-content text-2xl font-black tracking-widest text-center">
              TRINK<Text className="text-accent-ink">DUELL</Text>
            </Text>
            <Text className="text-content-muted text-[10px] font-semibold uppercase tracking-widest mt-1.5 text-center">
              Account erstellen
            </Text>
          </View>

          {/* Form Card */}
          <View className="bg-surface border border-line rounded-3xl p-6 shadow-2xl">
            <Text className="text-content text-base font-black tracking-wide mb-5">Erstelle dein Profil</Text>

            {error && (
              <View className="bg-danger/10 border border-danger/20 rounded-xl p-3 mb-4 flex-row items-center space-x-2">
                <Ionicons name="alert-circle" size={18} color={c.danger} />
                <Text className="text-danger text-xs font-semibold flex-1 ml-2">{error}</Text>
              </View>
            )}

            {/* Input Username */}
            <View className="mb-3">
              <Text className="text-content-muted text-[9px] font-black uppercase tracking-wider mb-1.5">Username</Text>
              <View className="bg-surface border border-line rounded-2xl flex-row items-center px-4 py-2.5">
                <Ionicons name="person-outline" size={16} color="rgba(255,255,255,0.4)" />
                <TextInput
                  placeholder="z. B. max_muster"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  editable={!loading}
                  className="flex-1 text-content font-bold text-sm ml-3"
                />
              </View>
            </View>

            {/* Input E-Mail */}
            <View className="mb-3">
              <Text className="text-content-muted text-[9px] font-black uppercase tracking-wider mb-1.5">E-Mail Adresse</Text>
              <View className="bg-surface border border-line rounded-2xl flex-row items-center px-4 py-2.5">
                <Ionicons name="mail-outline" size={16} color="rgba(255,255,255,0.4)" />
                <TextInput
                  placeholder="dein.name@domain.de"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  editable={!loading}
                  className="flex-1 text-content font-bold text-sm ml-3"
                />
              </View>
            </View>

            {/* Input Password */}
            <View className="mb-3">
              <Text className="text-content-muted text-[9px] font-black uppercase tracking-wider mb-1.5">Passwort</Text>
              <View className="bg-surface border border-line rounded-2xl flex-row items-center px-4 py-2.5">
                <Ionicons name="lock-closed-outline" size={16} color="rgba(255,255,255,0.4)" />
                <TextInput
                  placeholder="••••••••"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  editable={!loading}
                  className="flex-1 text-content font-bold text-sm ml-3"
                />
              </View>
            </View>

            {/* Input Password Confirmation */}
            <View className="mb-5">
              <Text className="text-content-muted text-[9px] font-black uppercase tracking-wider mb-1.5">Passwort bestätigen</Text>
              <View className="bg-surface border border-line rounded-2xl flex-row items-center px-4 py-2.5">
                <Ionicons name="lock-closed-outline" size={16} color="rgba(255,255,255,0.4)" />
                <TextInput
                  placeholder="••••••••"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  editable={!loading}
                  className="flex-1 text-content font-bold text-sm ml-3"
                />
              </View>
            </View>

            {/* Terms & Privacy Acceptance */}
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                setAcceptedTerms((prev) => !prev);
              }}
              disabled={loading}
              className="flex-row items-start mb-5"
            >
              <View
                className={`w-5 h-5 rounded-md border items-center justify-center mr-2.5 mt-0.5 ${
                  acceptedTerms ? "bg-accent-2 border-accent-2" : "border-line"
                }`}
              >
                {acceptedTerms && <Ionicons name="checkmark" size={14} color={c.content} />}
              </View>
              <Text className="text-content-muted text-xs leading-relaxed flex-1">
                Ich bin 18 Jahre oder älter und akzeptiere die{" "}
                <Text
                  className="text-accent-ink font-bold"
                  onPress={(e) => {
                    e.stopPropagation();
                    triggerHaptic("light");
                    router.push("/legal/terms");
                  }}
                >
                  Nutzungsbedingungen
                </Text>{" "}
                (inkl. Null-Toleranz gegen anstößige Inhalte) und die{" "}
                <Text
                  className="text-accent-ink font-bold"
                  onPress={(e) => {
                    e.stopPropagation();
                    triggerHaptic("light");
                    router.push("/legal/privacy");
                  }}
                >
                  Datenschutzerklärung
                </Text>
                .
              </Text>
            </TouchableOpacity>

            {/* Register Button */}
            <TouchableOpacity
              onPress={handleRegister}
              disabled={loading || !acceptedTerms}
              className={`rounded-2xl py-4 items-center justify-center shadow-lg active:scale-95 ${
                loading || !acceptedTerms ? "bg-accent-2/50 opacity-70" : "bg-accent-2"
              }`}
            >
              {loading ? (
                <View className="flex-row items-center space-x-2">
                  <ActivityIndicator color={c.content} size="small" />
                  <Text className="text-content text-xs font-black uppercase tracking-wider ml-2">Registrierung läuft...</Text>
                </View>
              ) : (
                <Text className="text-content text-sm font-black uppercase tracking-wider">Registrieren & Starten</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Foot Links */}
          <View className="flex-row justify-center mt-6 space-x-2">
            <Text className="text-content-muted text-xs font-semibold">Bereits ein Konto?</Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                router.push("/(auth)/login");
              }}
              disabled={loading}
            >
              <Text className="text-accent-ink text-xs font-black ml-1">Hier einloggen</Text>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
