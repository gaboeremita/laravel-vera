import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import '../css/app.css';
import { ThemeProvider } from './contexts/ThemeContext.tsx';
import { store } from './store/store.ts';
import { Ziggy } from './ziggy.js';
import AuthenticatedLayout from './layouts/AuthenticatedLayout.tsx';
import AssistantLayout from './layouts/AssistantLayout.tsx';
import LoginPage from './pages/LoginPage.tsx';
import DocumentPage from './pages/DocumentPage.tsx';
import HomePage from './pages/HomePage.tsx';
import AssistantsPage from './pages/AssistantsPage.tsx';
import CreateAssistantPage from './pages/CreateAssistantPage.tsx';
import EditAssistantPage from './pages/EditAssistantPage.tsx';
import ConversationsPage from './pages/ConversationsPage.tsx';
import ChatPage from './pages/ChatPage.tsx';
import ArchivePage from './pages/ArchivePage.tsx';
import ArchivesPage from './pages/ArchivesPage.tsx';
import CreateArchivePage from './pages/CreateArchivePage.tsx';
import PromptPage from './pages/PromptPage.tsx';
import SettingsPage from './pages/SettingsPage.tsx';
import ProvidersPage from './pages/ProvidersPage.tsx';
import { PROVIDER_TYPES } from './components/ai/providerTypes.ts';
import WorldsPage from './pages/world/WorldsPage.tsx';
import CreateWorldPage from './pages/world/CreateWorldPage.tsx';
import EditWorldPage from './pages/world/EditWorldPage.tsx';
import NpcsPage from './pages/world/NpcsPage.tsx';
import AllConversationsPage from './pages/AllConversationsPage.tsx';
import CreateNpcPage from './pages/world/CreateNpcPage.tsx';
import WorldPage from './pages/world/WorldPage.tsx';
import WorldSessionsPage from './pages/world/WorldSessionsPage.tsx';
import MemoryPage from './pages/MemoryPage.tsx';
import DiscordPage from './pages/DiscordPage.tsx';
import McpServersPage from './pages/McpServersPage.tsx';

globalThis.Ziggy = Ziggy;

const root = document.getElementById('root');
if (!root) throw new Error('The page has no element for the app.');

createRoot(root).render(
    <StrictMode>
        <Provider store={store}>
            <ThemeProvider>
                <BrowserRouter>
                    <Routes>
                        <Route path="/login" element={<LoginPage />} />
                        <Route element={<AuthenticatedLayout />}>
                            <Route path="/" element={<HomePage />} />

                            {/* Assistant management */}
                            <Route path="/assistants" element={<AssistantsPage />} />
                            <Route path="/assistants/create" element={<CreateAssistantPage />} />
                            <Route path="/worlds" element={<WorldsPage />} />
                            <Route path="/worlds/create" element={<CreateWorldPage />} />
                            <Route path="/worlds/:worldId/edit" element={<EditWorldPage />} />
							<Route path="/worlds/:worldId/sessions" element={<WorldSessionsPage />} />
							<Route path="/worlds/:worldId" element={<WorldPage />} />
                            <Route path="/npcs" element={<NpcsPage />} />
                            <Route path="/conversations" element={<AllConversationsPage />} />
                            <Route path="/conversations/:conversationId" element={<AllConversationsPage />} />
                            <Route path="/archives" element={<ArchivesPage />} />
                            <Route path="/archives/create" element={<CreateArchivePage />} />
                            <Route path="/archives/:archiveId" element={<ArchivePage />} />
                            <Route path="/archives/:archiveId/documents/:documentId" element={<DocumentPage />} />
                            <Route path="/mcp-servers" element={<McpServersPage />} />
                            <Route path="/npcs/create" element={<CreateNpcPage />} />
							<Route path="/npcs/:assistantId/edit" element={<EditAssistantPage kind="world_npc" />} />
                            <Route path="/assistants/:assistantId/edit" element={<EditAssistantPage />} />

                            {/* Assistant-scoped routes */}
                            <Route path="/assistants/:assistantId" element={<AssistantLayout />}>
                                <Route path="conversations" element={<ConversationsPage />} />
                                <Route path="conversations/:id" element={<ChatPage />} />
                                <Route path="conversations/:id/memory" element={<MemoryPage />} />
                                <Route path="prompt" element={<PromptPage />} />
                                <Route path="archive" element={<ArchivePage />} />
                                <Route path="settings" element={<SettingsPage />} />
                                <Route path="providers" element={<ProvidersPage key="ai" type={PROVIDER_TYPES.ai} />} />
                                <Route path="image-gen-providers" element={<ProvidersPage key="imageGen" type={PROVIDER_TYPES.imageGen} />} />
                                <Route path="video-gen-providers" element={<ProvidersPage key="videoGen" type={PROVIDER_TYPES.videoGen} />} />
                                <Route path="voice" element={<ProvidersPage key="voice" type={PROVIDER_TYPES.voice} />} />
                                <Route path="mcp-servers" element={<McpServersPage />} />
                                <Route path="discord" element={<DiscordPage />} />
                            </Route>
                        </Route>
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </BrowserRouter>
            </ThemeProvider>
        </Provider>
    </StrictMode>
);
