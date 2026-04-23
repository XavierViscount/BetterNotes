const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    frame: false, // For custom title bar/glass look
    transparent: true,
    backgroundColor: '#00000000', // Fully transparent
    vibrancy: 'under-window', // macOS glass effect
    visualEffectState: 'active',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    titleBarStyle: 'hiddenInset' // For nice spacing on macOS
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Open the DevTools.
  // mainWindow.webContents.openDevTools();
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

// --- IPC Handlers for File System ---

let localNotesDir = path.join(process.cwd(), 'notes');

function setNotesDir(newDir) {
    if (newDir && fs.existsSync(newDir)) {
        localNotesDir = newDir;
        return true;
    }
    return false;
}

if (!fs.existsSync(localNotesDir)) {
  fs.mkdirSync(localNotesDir, { recursive: true });
}

// Create a Welcome note if the directory is empty
if (fs.readdirSync(localNotesDir).length === 0) {
  const welcomeContent = `# Welcome to Better Notes! 📝

This is your new writing space. Better Notes is designed to be fast, beautiful, and distraction-free.

### 🚀 Quick Start
- **New Note**: Press \`Ctrl + N\` or click the plus button.
- **Search**: Press \`Ctrl + F\` to find your thoughts.
- **Focus Mode**: Press \`Ctrl + B\` to hide the sidebar.
- **Tags**: Add tags like \`Tags: work, ideas\` to the top of your note.

### 🛠️ Customization
Go to **Settings** to change themes, font sizes, and your notes folder.

Happy writing!
`;
  fs.writeFileSync(path.join(localNotesDir, 'Welcome to Better Notes.md'), welcomeContent, 'utf8');
}

ipcMain.handle('select-directory', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory']
    });
    if (!result.canceled && result.filePaths.length > 0) {
        setNotesDir(result.filePaths[0]);
        return result.filePaths[0];
    }
    return null;
});

ipcMain.handle('get-notes-dir', () => localNotesDir);

ipcMain.handle('get-notes', async () => {
  const files = fs.readdirSync(localNotesDir);
  const notes = files
    .filter(file => file.endsWith('.txt') || file.endsWith('.md'))
    .map(file => {
      const filePath = path.join(localNotesDir, file);
      const stats = fs.statSync(filePath);
      return {
        id: file,
        name: file.replace(/\.(txt|md)$/, ''),
        path: filePath,
        modified: stats.mtime,
        content: fs.readFileSync(filePath, 'utf8')
      };
    })
    .sort((a, b) => b.modified - a.modified);
  return notes;
});

ipcMain.handle('save-note', async (event, note) => {
  const oldPath = path.join(localNotesDir, note.id);
  const newFileName = `${note.name || 'Untitled'}.md`;
  const newPath = path.join(localNotesDir, newFileName);
  
  if (oldPath !== newPath) {
    // If name changed, rename file
    if (fs.existsSync(oldPath)) {
        fs.renameSync(oldPath, newPath);
    }
    note.id = newFileName;
    note.path = newPath;
  }
  
  fs.writeFileSync(newPath, note.content, 'utf8');
  const stats = fs.statSync(newPath);
  return { modified: stats.mtime, id: newFileName };
});

ipcMain.handle('delete-note', async (event, noteId) => {
  const filePath = path.join(localNotesDir, noteId);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    return true;
  }
  return false;
});

ipcMain.handle('create-note', async (event, name) => {
  const fileName = `${name || 'Untitled'}.md`;
  let filePath = path.join(localNotesDir, fileName);
  
  // Handle duplicate names
  let counter = 1;
  let finalFileName = fileName;
  while (fs.existsSync(filePath)) {
      finalFileName = `${name || 'Untitled'} (${counter}).md`;
      filePath = path.join(localNotesDir, finalFileName);
      counter++;
  }

  fs.writeFileSync(filePath, '', 'utf8');
  const stats = fs.statSync(filePath);
  return {
    id: finalFileName,
    name: finalFileName.replace(/\.(txt|md)$/, ''),
    path: filePath,
    modified: stats.mtime,
    content: ''
  };
});

ipcMain.handle('export-pdf', async (event, title, content) => {
    const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Export to PDF',
        defaultPath: `${title || 'note'}.pdf`,
        filters: [{ name: 'PDF Files', extensions: ['pdf'] }]
    });

    if (result.canceled || !result.filePath) return false;

    // We create a temporary hidden window to render the note for PDF export
    const pdfWin = new BrowserWindow({ show: false });
    const htmlContent = `
        <html>
            <head>
                <style>
                    body { font-family: 'Inter', sans-serif; padding: 40px; color: #333; line-height: 1.6; }
                    h1 { font-size: 24px; margin-bottom: 20px; border-bottom: 1px solid #eee; padding-bottom: 10px; }
                    .content { white-space: pre-wrap; font-size: 14px; }
                </style>
            </head>
            <body>
                <h1>${title}</h1>
                <div class="content">${content}</div>
            </body>
        </html>
    `;
    
    await pdfWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);
    
    const pdfData = await pdfWin.webContents.printToPDF({
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        pageSize: 'A4',
        printBackground: true
    });

    fs.writeFileSync(result.filePath, pdfData);
    pdfWin.close();
    return true;
});

ipcMain.on('close-window', () => {
    mainWindow.close();
});

ipcMain.on('minimize-window', () => {
    mainWindow.minimize();
});

ipcMain.on('maximize-window', () => {
    if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
    } else {
        mainWindow.maximize();
    }
});
