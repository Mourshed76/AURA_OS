import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { Desktop } from './components/Desktop';
import { Dock } from './components/Taskbar';
import { Window } from './components/Window';
import { Launchpad } from './components/Launchpad';
import { MenuBar } from './components/MenuBar';
import { APPS } from './constants';
import type { WindowInstance, AppDefinition, OSAction } from './types';
import { useSettings } from './context/SettingsContext';
import { LoginScreen } from './components/LoginScreen';

const App: React.FC = () => {
    const { wallpaper, username } = useSettings();
    const [windows, setWindows] = useState<WindowInstance[]>([]);
    const [activeWindowId, setActiveWindowId] = useState<string | null>(null);
    const [nextZIndex, setNextZIndex] = useState<number>(10);
    const [launchpadOpen, setLaunchpadOpen] = useState<boolean>(false);
    const [nextWindowId, setNextWindowId] = useState<number>(0);
    const [fullScreenWindowId, setFullScreenWindowId] = useState<string | null>(null);
    const [isOsChromeVisible, setIsOsChromeVisible] = useState(false);

    useEffect(() => {
        document.body.style.backgroundImage = `url(${wallpaper})`;
        document.body.style.backgroundSize = 'cover';
        document.body.style.backgroundPosition = 'center';
        document.body.style.transition = 'background-image 0.5s ease-in-out';
    }, [wallpaper]);

    const activeApp = useMemo(() => {
        const activeId = fullScreenWindowId || activeWindowId;
        if (!activeId) return null;
        const activeWin = windows.find(win => win.id === activeId);
        return activeWin ? APPS.find(app => app.id === activeWin.appId) : null;
    }, [activeWindowId, windows, fullScreenWindowId]);

    const focusWindow = useCallback((id: string) => {
        if (id === activeWindowId && !launchpadOpen) return;
        
        setLaunchpadOpen(false);
        setActiveWindowId(id);
        setWindows(prevWindows =>
            prevWindows.map(win =>
                win.id === id ? { ...win, zIndex: nextZIndex } : win
            )
        );
        setNextZIndex(prevZ => prevZ + 1);
    }, [activeWindowId, nextZIndex, launchpadOpen]);

    const toggleMinimize = useCallback((id: string) => {
        const windowToToggle = windows.find(win => win.id === id);
        if (!windowToToggle) return;
        
        if (windowToToggle.isFullScreen) {
            setFullScreenWindowId(null);
        }

        if (windowToToggle.isMinimized) {
            focusWindow(id);
        }

        setWindows(prev =>
            prev.map(win =>
                win.id === id ? { ...win, isMinimized: !win.isMinimized, isFullScreen: false } : win
            )
        );
        
        if (!windowToToggle.isMinimized && activeWindowId === id) {
             const remainingWindows = windows.filter(w => w.id !== id && !w.isMinimized);
             if (remainingWindows.length > 0) {
                const topWindow = remainingWindows.reduce((prev, current) => (prev.zIndex > current.zIndex) ? prev : current);
                setActiveWindowId(topWindow.id);
             } else {
                setActiveWindowId(null);
             }
        }
    }, [windows, activeWindowId, focusWindow]);

    const openApp = useCallback((app: AppDefinition) => {
        setLaunchpadOpen(false);

        const existingWindow = windows.find(win => win.appId === app.id);
        if (existingWindow) {
            if (existingWindow.isMinimized) {
                toggleMinimize(existingWindow.id);
            } else {
                focusWindow(existingWindow.id);
            }
            return;
        }
        
        const openWindowsCount = windows.filter(win => !win.isMinimized).length;
        const staggerOffset = 25 * (openWindowsCount % 10);
        const defaultWidth = app.defaultSize?.width ?? 720;
        const defaultHeight = app.defaultSize?.height ?? 540;

        const newWindow: WindowInstance = {
            id: `win-${nextWindowId}`,
            appId: app.id,
            title: app.name,
            x: window.innerWidth / 2 - defaultWidth / 2 + staggerOffset,
            y: window.innerHeight / 2 - defaultHeight / 2 - 100 + staggerOffset,
            width: defaultWidth,
            height: defaultHeight,
            zIndex: nextZIndex,
            isMinimized: false,
            isMaximized: false,
            isFullScreen: false,
            component: app.component,
            icon: app.icon
        };
        setWindows(prev => [...prev, newWindow]);
        setActiveWindowId(newWindow.id);
        setNextZIndex(prev => prev + 1);
        setNextWindowId(prev => prev + 1);
    }, [nextZIndex, nextWindowId, windows, focusWindow, toggleMinimize]);
    
    const closeWindow = useCallback((id: string) => {
        if(id === fullScreenWindowId) {
            setFullScreenWindowId(null);
        }
        setWindows(prev => prev.filter(win => win.id !== id));
        if (activeWindowId === id) {
             const remainingWindows = windows.filter(win => win.id !== id && !win.isMinimized);
             if (remainingWindows.length > 0) {
                const topWindow = remainingWindows.reduce((prev, current) => (prev.zIndex > current.zIndex) ? prev : current);
                setActiveWindowId(topWindow.id);
             } else {
                setActiveWindowId(null);
             }
        }
    }, [activeWindowId, windows, fullScreenWindowId]);

    const toggleFullScreen = useCallback((id: string) => {
        setWindows(prev =>
            prev.map(win => {
                if (win.id !== id) return win;

                if (win.isFullScreen) {
                    setFullScreenWindowId(null);
                    return { ...win, isFullScreen: false, ...win.preMaximizedState };
                } else {
                    setFullScreenWindowId(id);
                    return {
                        ...win,
                        isFullScreen: true,
                        preMaximizedState: win.isMaximized ? win.preMaximizedState : { x: win.x, y: win.y, width: win.width, height: win.height },
                    };
                }
            })
        );
        focusWindow(id);
    }, [focusWindow]);
    
    const toggleMaximize = useCallback((id: string) => {
        setWindows(prev =>
            prev.map(win => {
                if (win.id !== id) return win;

                if (win.isMaximized) {
                    return {
                        ...win,
                        isMaximized: false,
                        x: win.preMaximizedState?.x ?? win.x,
                        y: win.preMaximizedState?.y ?? win.y,
                        width: win.preMaximizedState?.width ?? win.width,
                        height: win.preMaximizedState?.height ?? win.height,
                    };
                } else {
                    return {
                        ...win,
                        isMaximized: true,
                        preMaximizedState: { x: win.x, y: win.y, width: win.width, height: win.height },
                    };
                }
            })
        );
        focusWindow(id);
    }, [focusWindow]);

    const updateWindowPosition = useCallback((id: string, newX: number, newY: number) => {
        setWindows(prev =>
            prev.map(win =>
                win.id === id ? { ...win, x: newX, y: newY } : win
            )
        );
    }, []);

    const updateWindowSize = useCallback((id: string, newWidth: number, newHeight: number) => {
        setWindows(prev =>
            prev.map(win =>
                win.id === id ? { ...win, width: newWidth, height: newHeight } : win
            )
        );
    }, []);

    const handleExecuteAction = useCallback((action: OSAction) => {
        if (!action || !action.action) return;

        switch (action.action) {
            case 'open_app':
                const appIdToOpen = action.payload.appId;
                const appToOpen = APPS.find(app => app.id === appIdToOpen);
                if (appToOpen) {
                    openApp(appToOpen);
                } else {
                    console.warn(`Aura tried to open an unknown app: ${appIdToOpen}`);
                }
                break;
            default:
                console.warn(`Unknown OS action: ${action.action}`);
        }
    }, [openApp]);


    if (!username) {
        return <LoginScreen />;
    }
    
    const fullScreenInstance = windows.find(w => w.id === fullScreenWindowId);

    if (fullScreenInstance) {
        return (
            <div className="w-screen h-screen overflow-hidden font-sans relative" onMouseLeave={() => setIsOsChromeVisible(false)}>
                <div className="absolute top-0 left-0 right-0 h-1 z-[3001]" onMouseEnter={() => setIsOsChromeVisible(true)} />
                <div className="absolute bottom-0 left-0 right-0 h-1 z-[3001]" onMouseEnter={() => setIsOsChromeVisible(true)} />

                <MenuBar
                    activeAppName={activeApp?.name ?? "Finder"}
                    isFullScreenMode={true}
                    isVisible={isOsChromeVisible}
                />
                <main onMouseEnter={() => setIsOsChromeVisible(false)}>
                    <Window
                        key={fullScreenInstance.id}
                        instance={fullScreenInstance}
                        onClose={closeWindow}
                        onMinimize={toggleMinimize}
                        onMaximize={toggleMaximize}
                        onToggleFullScreen={toggleFullScreen}
                        onFocus={focusWindow}
                        onPositionChange={updateWindowPosition}
                        onSizeChange={updateWindowSize}
                        isActive={true}
                        onExecuteAction={handleExecuteAction}
                    />
                </main>
                <Dock
                    windows={windows}
                    onToggleMinimize={toggleMinimize}
                    onFocus={focusWindow}
                    onLaunchpadClick={() => {}}
                    activeWindowId={fullScreenInstance.id}
                    onOpenApp={openApp}
                    isFullScreenMode={true}
                    isVisible={isOsChromeVisible}
                />
            </div>
        )
    }

    return (
        <div className="w-screen h-screen overflow-hidden font-sans">
            <MenuBar activeAppName={activeApp?.name ?? "Finder"} />
            <Desktop onOpenApp={openApp} />
             <Launchpad
                isOpen={launchpadOpen}
                onOpenApp={openApp}
                onClose={() => setLaunchpadOpen(false)}
            />
            <main>
                {windows.filter(w => !w.isMinimized).map(win => (
                    <Window
                        key={win.id}
                        instance={win}
                        onClose={closeWindow}
                        onMinimize={toggleMinimize}
                        onMaximize={toggleMaximize}
                        onToggleFullScreen={toggleFullScreen}
                        onFocus={focusWindow}
                        onPositionChange={updateWindowPosition}
                        onSizeChange={updateWindowSize}
                        isActive={win.id === activeWindowId}
                        onExecuteAction={handleExecuteAction}
                    />
                ))}
            </main>
            <Dock
                windows={windows}
                onToggleMinimize={toggleMinimize}
                onFocus={focusWindow}
                onLaunchpadClick={() => setLaunchpadOpen(prev => !prev)}
                activeWindowId={activeWindowId}
                onOpenApp={openApp}
            />
        </div>
    );
};

export default App;