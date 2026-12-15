import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BrandTile } from '../src/components/BrandTile';
import { AuthProvider } from '../src/context/AuthContext';
import { FavoritesProvider } from '../src/context/FavoritesContext';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { registerForPushNotifications } from '../src/services/notifications';
import { FONTS } from '../src/theme/design';

function HeaderLogo({ title }: Readonly<{ title?: string }>) {
    const { colors } = useTheme();

    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <BrandTile size={26} />
            {title ? (
                <Text style={{ color: colors.text, fontFamily: FONTS.bold, fontSize: 16 }}>
                    {title}
                </Text>
            ) : null}
        </View>
    );
}

function AppContent() {
    const { colors, resolvedScheme } = useTheme();

    useEffect(() => {
        registerForPushNotifications();
    }, []);

    return (
        <>
            <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
            <Stack
                screenOptions={{
                    headerStyle: { backgroundColor: colors.background },
                    headerTintColor: colors.text,
                    headerTitle: ({ children }) => (
                        <HeaderLogo title={typeof children === 'string' ? children : undefined} />
                    ),
                    headerShadowVisible: false,
                    contentStyle: { backgroundColor: colors.background },
                }}
            >
                <Stack.Screen
                    name="(tabs)"
                    options={{ headerShown: false }}
                />
                <Stack.Screen
                    name="parking/[id]"
                    options={{
                        title: 'Estacionamento',
                        headerShown: false,
                    }}
                />
                <Stack.Screen
                    name="contribute"
                    options={{ title: 'Adicionar estacionamento', presentation: 'modal' }}
                />
                <Stack.Screen name="login" options={{ title: 'Entrar', headerBackButtonDisplayMode: 'minimal' }} />
                <Stack.Screen
                    name="forgot-password"
                    options={{ title: 'Recuperar palavra-passe', headerBackButtonDisplayMode: 'minimal' }}
                />
                <Stack.Screen
                    name="suggest/[id]"
                    options={{ title: 'Sugerir alteração', presentation: 'modal' }}
                />
                <Stack.Screen
                    name="admin"
                    options={{ title: 'Administração', headerBackButtonDisplayMode: 'minimal' }}
                />
            </Stack>
        </>
    );
}

export default function RootLayout() {
    const [fontsLoaded, fontError] = useFonts({
        Barlow_400Regular: require('./../assets/fonts/Barlow-Regular.ttf'),
        Barlow_500Medium: require('./../assets/fonts/Barlow-Medium.ttf'),
        Barlow_600SemiBold: require('./../assets/fonts/Barlow-SemiBold.ttf'),
        Barlow_700Bold: require('./../assets/fonts/Barlow-Bold.ttf'),
        Barlow_800ExtraBold: require('./../assets/fonts/Barlow-ExtraBold.ttf'),
        BarlowCondensed_700Bold: require('./../assets/fonts/BarlowCondensed-Bold.ttf'),
        BarlowCondensed_800ExtraBold: require('./../assets/fonts/BarlowCondensed-ExtraBold.ttf'),
    });

    if (!fontsLoaded && !fontError) {
        return <View style={{ flex: 1, backgroundColor: '#F2F4F7' }} />;
    }

    return (
        <SafeAreaProvider>
            <ThemeProvider>
                <AuthProvider>
                    <FavoritesProvider>
                        <AppContent />
                    </FavoritesProvider>
                </AuthProvider>
            </ThemeProvider>
        </SafeAreaProvider>
    );
}
