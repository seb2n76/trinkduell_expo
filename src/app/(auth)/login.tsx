import React, { useState } from "react";
import { View, Text, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../_layout";
import { triggerHaptic } from "@/services/haptics";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColors } from "@/services/theme";
import { BrandLogo, Button, StickerSurface, TextField } from "@/components/ui";

export default function LoginScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!identifier.trim() || !password.trim()) {
      await triggerHaptic("error");
      setError("Bitte fülle beide Felder aus.");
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

      await Promise.race([login(identifier.trim(), password), timeoutPromise]);
    } catch (e: unknown) {
      await triggerHaptic("error");
      const errorMsg = e instanceof Error ? e.message : "Anmeldung fehlgeschlagen.";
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
          {/* Wortmarke */}
          <View className="mb-6">
            <BrandLogo size="lg" />
            <Text className="text-content-muted font-body-medium text-base mt-5">
              Euer Abend. Eure Punkte. Eure Spiele.
            </Text>
          </View>

          <Text className="text-content font-display-bold text-3xl leading-tight mb-5">
            Hey, schön dass{"\n"}du wieder da bist!
          </Text>

          {error ? (
            <StickerSurface tone="surface" shadow={2} className="p-3.5 mb-4 flex-row items-center">
              <Ionicons name="alert-circle" size={20} color={c.danger} />
              <Text className="text-danger font-body-semibold text-sm flex-1 ml-2.5">{error}</Text>
            </StickerSurface>
          ) : null}

          <TextField
            label="Name oder E-Mail"
            icon="person"
            placeholder="dein.name@domain.de oder max_muster"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            editable={!loading}
            containerClassName="mb-4"
          />

          <TextField
            label="Passwort"
            icon="lock-closed"
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            editable={!loading}
            containerClassName="mb-5"
          />

          <Button
            label={loading ? "Anmeldung läuft…" : "Los geht’s"}
            iconRight={loading ? undefined : "arrow-forward"}
            loading={loading}
            onPress={handleLogin}
          />

          <TouchableOpacity
            onPress={() => {
              triggerHaptic("light");
              router.push("/(auth)/forgot-password");
            }}
            disabled={loading}
            className="mt-4 py-2 self-center"
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text className="text-accent-ink font-body-semibold text-sm underline">
              Passwort vergessen?
            </Text>
          </TouchableOpacity>

          <View className="flex-row justify-center items-center mt-8">
            <Text className="text-content-muted font-body-medium text-base">Noch nicht dabei? </Text>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                router.push("/(auth)/register");
              }}
              disabled={loading}
              className="py-2"
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text className="text-accent-ink font-body-bold text-base underline">
                Konto anlegen
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
