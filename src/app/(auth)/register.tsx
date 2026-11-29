import React, { useState } from "react";
import { View, Text, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../_layout";
import { triggerHaptic } from "@/services/haptics";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { BrandLogo, Button, StickerSurface, TextField } from "@/components/ui";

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
      setError("Bitte fülle alle Felder aus.");
      return;
    }

    if (password !== confirmPassword) {
      await triggerHaptic("error");
      setError("Die Passwörter stimmen nicht überein.");
      return;
    }

    // Must match the server's minimum (LIMITS.password in api/src/validation.ts) —
    // otherwise the client waves a password through that the server rejects.
    if (password.length < 8) {
      await triggerHaptic("error");
      setError("Das Passwort muss mindestens 8 Zeichen lang sein.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await triggerHaptic("success");

      // 10-second timeout race condition for slow network / backend cold start
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error("Der Server braucht gerade etwas länger. Versuch es bitte gleich nochmal."));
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
        <View className="flex-1 justify-center px-6 py-10 w-full max-w-md self-center">
          <View className="mb-5">
            <BrandLogo size="sm" />
            <Text className="text-content font-display-bold text-3xl mt-4">
              Komm mit in die Runde!
            </Text>
            <Text className="text-content-muted font-body-medium text-sm mt-1">
              Kurz registrieren und direkt loslegen.
            </Text>
          </View>

          {error ? (
            <StickerSurface tone="surface" shadow={2} className="p-3.5 mb-4 flex-row items-center">
              <Ionicons name="alert-circle" size={20} color={c.danger} />
              <Text className="text-danger font-body-semibold text-sm flex-1 ml-2.5">{error}</Text>
            </StickerSurface>
          ) : null}

          <TextField
            label="Benutzername"
            icon="person"
            placeholder="z. B. max_muster"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            editable={!loading}
            containerClassName="mb-3.5"
          />

          <TextField
            label="E-Mail-Adresse"
            icon="mail"
            placeholder="dein.name@domain.de"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            editable={!loading}
            containerClassName="mb-3.5"
          />

          <TextField
            label="Passwort"
            icon="lock-closed"
            placeholder="Mindestens 8 Zeichen"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            editable={!loading}
            containerClassName="mb-3.5"
          />

          <TextField
            label="Passwort bestätigen"
            icon="lock-closed"
            placeholder="Nochmal eingeben"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            autoCapitalize="none"
            editable={!loading}
            containerClassName="mb-5"
          />

          {/* Rechtlich unveraenderter Zustimmungstext */}
          <TouchableOpacity
            onPress={() => {
              triggerHaptic("light");
              setAcceptedTerms((prev) => !prev);
            }}
            disabled={loading}
            className="flex-row items-start mb-5 py-1"
            style={{ minHeight: 44 }}
          >
            <View
              className="w-6 h-6 rounded-md items-center justify-center mr-3 mt-0.5"
              style={{
                backgroundColor: acceptedTerms ? c.accent2 : c.surface,
                borderWidth: 2,
                borderColor: c.ink,
              }}
            >
              {acceptedTerms ? (
                <Ionicons name="checkmark" size={16} color={c.onAccent2} />
              ) : null}
            </View>
            <Text className="text-content-muted font-body text-xs leading-relaxed flex-1">
              Ich bin 18 Jahre oder älter und akzeptiere die{" "}
              <Text
                className="text-accent-ink font-body-bold underline"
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
                className="text-accent-ink font-body-bold underline"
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

          <Button
            label={loading ? "Konto wird erstellt…" : "Konto anlegen"}
            variant="secondary"
            iconRight={loading ? undefined : "arrow-forward"}
            loading={loading}
            disabled={!acceptedTerms}
            onPress={handleRegister}
          />

          <View className="flex-row justify-center items-center mt-6">
            <Text className="text-content-muted font-body-medium text-sm">Schon ein Konto? </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                router.push("/(auth)/login");
              }}
              disabled={loading}
              className="py-2"
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text className="text-accent-ink font-body-bold text-sm underline">
                Hier anmelden
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
