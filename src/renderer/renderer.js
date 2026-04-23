// --- State Management ---
let currentNotes = [];
let activeNoteId = null;
let saveTimeout = null;
let pinnedNotes = JSON.parse(localStorage.getItem('pinned-notes') || '[]');

// --- Settings State ---
let settings = {
    theme: 'dark',
    fontSize: 16,
    autoSaveDelay: 1000
};

let isPreviewMode = false;
let selectedTag = null;

// --- DOM Elements ---
const notesList = document.getElementById('notesList');
const searchInput = document.getElementById('searchInput');
const newNoteBtn = document.getElementById('newNoteBtn');
const noNoteSelected = document.getElementById('noNoteSelected');
const editorArea = document.getElementById('editorArea');
const noteTitleInput = document.getElementById('noteTitle');
const noteContentInput = document.getElementById('noteContent');
const deleteNoteBtn = document.getElementById('deleteNoteBtn');
const wordCountDisplay = document.getElementById('wordCount');
const lastModifiedDisplay = document.getElementById('lastModified');
const saveStatus = document.getElementById('saveStatus');
const noteTagsInput = document.getElementById('noteTags');
const markdownPreview = document.getElementById('markdownPreview');
const previewToggleBtn = document.getElementById('previewToggleBtn');
const tagsSidebar = document.getElementById('tagsContainer');

// Window controls
const closeBtn = document.getElementById('closeBtn');
const minimizeBtn = document.getElementById('minimizeBtn');
const maximizeBtn = document.getElementById('maximizeBtn');
const exportPdfBtn = document.getElementById('exportPdfBtn');
const focusToggleBtn = document.getElementById('focusToggleBtn');
const copyNoteBtn = document.getElementById('copyNoteBtn');
const sidebar = document.querySelector('.sidebar');

// Settings Elements
const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const themeSelect = document.getElementById('themeSelect');
const fontSizeRange = document.getElementById('fontSizeRange');
const fontSizeDisplay = document.getElementById('fontSizeDisplay');
const autoSaveDelay = document.getElementById('autoSaveDelay');
const notesDirInput = document.getElementById('notesDirInput');
const changeDirBtn = document.getElementById('changeDirBtn');

// --- Initialization ---
async function init() {
    // Initialize Lucide icons
    lucide.createIcons();
    
    // Load settings
    loadSettings();
    
    // Load notes
    await loadNotes();
    
    // Setup Event Listeners
    setupEventListeners();
}

async function loadNotes() {
    currentNotes = await window.api.getNotes();
    
    // Parse tags for each note
    currentNotes.forEach(note => {
        note.tags = parseTags(note.content);
    });

    renderTagsSidebar();
    renderNotesList(currentNotes);
}

function parseTags(content) {
    if (!content) return [];
    const lines = content.split('\n');
    if (lines[0] && lines[0].startsWith('Tags:')) {
        return lines[0].replace('Tags:', '').split(',').map(t => t.trim()).filter(t => t);
    }
    return [];
}

function renderTagsSidebar() {
    const allTags = new Set();
    currentNotes.forEach(note => {
        note.tags.forEach(tag => allTags.add(tag));
    });

    if (allTags.size === 0) {
        tagsSidebar.classList.add('hidden');
        return;
    }

    tagsSidebar.classList.remove('hidden');
    tagsSidebar.innerHTML = '';
    
    // Add "All" tag
    const allTag = document.createElement('span');
    allTag.className = `tag-badge ${!selectedTag ? 'active' : ''}`;
    allTag.textContent = 'All';
    allTag.onclick = () => filterByTag(null);
    tagsSidebar.appendChild(allTag);

    Array.from(allTags).sort().forEach(tag => {
        const badge = document.createElement('span');
        badge.className = `tag-badge ${selectedTag === tag ? 'active' : ''}`;
        badge.textContent = tag;
        badge.onclick = () => filterByTag(tag);
        tagsSidebar.appendChild(badge);
    });
}

function filterByTag(tag) {
    selectedTag = tag;
    renderTagsSidebar();
    const filteredBySearch = filterNotes(searchInput.value);
    const finalFiltered = tag ? filteredBySearch.filter(n => n.tags.includes(tag)) : filteredBySearch;
    renderNotesList(finalFiltered);
}

function renderNotesList(notesToRender) {
    notesList.innerHTML = '';
    
    // Sort: pinned first, then by modified date
    const sortedNotes = [...notesToRender].sort((a, b) => {
        const aPinned = pinnedNotes.includes(a.id);
        const bPinned = pinnedNotes.includes(b.id);
        if (aPinned && !bPinned) return -1;
        if (!aPinned && bPinned) return 1;
        return new Date(b.modified) - new Date(a.modified);
    });

    sortedNotes.forEach(note => {
        const item = document.createElement('div');
        const isPinned = pinnedNotes.includes(note.id);
        item.className = `note-item ${note.id === activeNoteId ? 'active' : ''} ${isPinned ? 'pinned' : ''}`;
        
        const noteTitle = note.name || 'Untitled';
        const preview = note.content.substring(0, 80).replace(/\n/g, ' ') || 'No content';
        
        item.innerHTML = `
            <div class="note-item-content" onclick="selectNote('${note.id}')">
                <div class="note-item-title">${noteTitle}</div>
                <div class="note-item-preview">${preview}</div>
            </div>
            <button class="pin-btn ${isPinned ? 'active' : ''}" onclick="togglePin(event, '${note.id}')">
                <i data-lucide="pin"></i>
            </button>
        `;
        
        notesList.appendChild(item);
    });
    lucide.createIcons();
}

function togglePin(event, noteId) {
    event.stopPropagation();
    if (pinnedNotes.includes(noteId)) {
        pinnedNotes = pinnedNotes.filter(id => id !== noteId);
    } else {
        pinnedNotes.push(noteId);
    }
    localStorage.setItem('pinned-notes', JSON.stringify(pinnedNotes));
    renderNotesList(filterNotes(searchInput.value));
}

function selectNote(noteId) {
    const note = currentNotes.find(n => n.id === noteId);
    if (!note) return;
    
    activeNoteId = noteId;
    
    // Update UI state
    noNoteSelected.classList.add('hidden');
    editorArea.classList.remove('hidden');
    
    // Fill data
    noteTitleInput.value = note.name;
    noteContentInput.value = stripTagsFromContent(note.content);
    noteTagsInput.value = note.tags.join(', ');
    
    // Reset preview mode when switching notes
    isPreviewMode = false;
    updatePreviewState();
    
    updateMetadata(note);
    highlightActiveNote();
    
    // Reset save status
    saveStatus.textContent = 'Saved';
}

function stripTagsFromContent(content) {
    if (!content) return '';
    const lines = content.split('\n');
    if (lines[0] && lines[0].startsWith('Tags:')) {
        return lines.slice(1).join('\n');
    }
    return content;
}

function highlightActiveNote() {
    document.querySelectorAll('.note-item').forEach(item => {
        const title = item.querySelector('.note-item-title').textContent;
        const note = currentNotes.find(n => n.id === activeNoteId);
        if (note && note.name === title) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
}

function updateMetadata(note) {
    const text = note.content || '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    wordCountDisplay.textContent = `${words} word${words === 1 ? '' : 's'}`;
    
    const date = new Date(note.modified);
    lastModifiedDisplay.textContent = `Last edited: ${date.toLocaleDateString()} ${date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
}

// --- Note Actions ---

async function createNewNote() {
    const newNote = await window.api.createNote('Untitled');
    currentNotes.unshift(newNote);
    selectNote(newNote.id);
}

async function deleteActiveNote() {
    if (!activeNoteId) return;
    
    const confirmed = confirm(`Are you sure you want to delete this note?`);
    if (!confirmed) return;
    
    await window.api.deleteNote(activeNoteId);
    currentNotes = currentNotes.filter(n => n.id !== activeNoteId);
    
    activeNoteId = null;
    editorArea.classList.add('hidden');
    noNoteSelected.classList.remove('hidden');
    
    renderNotesList(currentNotes);
}

async function exportToPdf() {
    if (!activeNoteId) return;
    const note = currentNotes.find(n => n.id === activeNoteId);
    if (!note) return;

    saveStatus.textContent = 'Exporting...';
    const success = await window.api.exportPDF(note.name, note.content);
    
    if (success) {
        saveStatus.textContent = 'Exported PDF';
        setTimeout(() => { saveStatus.textContent = 'Saved'; }, 2000);
    } else {
        saveStatus.textContent = 'Export failed';
        setTimeout(() => { saveStatus.textContent = 'Saved'; }, 2000);
    }
}

function handleAutoSave() {
    saveStatus.textContent = 'Saving...';
    
    if (saveTimeout) clearTimeout(saveTimeout);
    
    saveTimeout = setTimeout(async () => {
        if (!activeNoteId) return;
        
        const note = currentNotes.find(n => n.id === activeNoteId);
        
        note.name = noteTitleInput.value;
        const tagsLine = noteTagsInput.value.trim() ? `Tags: ${noteTagsInput.value.trim()}\n` : '';
        note.content = tagsLine + noteContentInput.value;
        note.tags = parseTags(note.content);
        
        const result = await window.api.saveNote(note);
        note.modified = result.modified;
        
        if (note.id !== result.id) {
            note.id = result.id;
            activeNoteId = result.id;
        }
        
        renderTagsSidebar();
        updateMetadata(note);
        renderNotesList(filterNotes(searchInput.value));
        saveStatus.textContent = 'Saved';
    }, settings.autoSaveDelay);
}

function togglePreview() {
    isPreviewMode = !isPreviewMode;
    updatePreviewState();
}

function toggleFocusMode() {
    sidebar.classList.toggle('collapsed');
    focusToggleBtn.classList.toggle('active');
}

async function copyNoteToClipboard() {
    if (!activeNoteId) return;
    const content = noteContentInput.value;
    await navigator.clipboard.writeText(content);
    
    // Quick feedback
    const originalText = saveStatus.textContent;
    saveStatus.textContent = 'Copied!';
    setTimeout(() => { saveStatus.textContent = originalText; }, 1500);
}

function updatePreviewState() {
    if (isPreviewMode) {
        markdownPreview.innerHTML = marked.parse(noteContentInput.value);
        markdownPreview.classList.remove('hidden');
        noteContentInput.classList.add('hidden');
        previewToggleBtn.classList.add('active');
        previewToggleBtn.innerHTML = '<i data-lucide="eye-off"></i>';
    } else {
        markdownPreview.classList.add('hidden');
        noteContentInput.classList.remove('hidden');
        previewToggleBtn.classList.remove('active');
        previewToggleBtn.innerHTML = '<i data-lucide="eye"></i>';
    }
    lucide.createIcons();
}

function filterNotes(query) {
    if (!query) return currentNotes;
    const lowerQuery = query.toLowerCase();
    return currentNotes.filter(note => 
        note.name.toLowerCase().includes(lowerQuery) || 
        note.content.toLowerCase().includes(lowerQuery)
    );
}

// --- Settings Logic ---

function loadSettings() {
    const savedSettings = localStorage.getItem('app-settings');
    if (savedSettings) {
        settings = { ...settings, ...JSON.parse(savedSettings) };
    }
    
    // Set notes directory from main process initial state
    window.api.getNotesDir().then(path => {
        notesDirInput.value = path;
    });

    applySettings();
    updateSettingsUI();
}

function applySettings() {
    // Apply Theme
    document.body.className = '';
    if (settings.theme !== 'dark') {
        document.body.classList.add(`${settings.theme}-theme`);
    }

    // Apply Font Size
    noteContentInput.style.fontSize = `${settings.fontSize}px`;
}

function updateSettingsUI() {
    themeSelect.value = settings.theme;
    fontSizeRange.value = settings.fontSize;
    fontSizeDisplay.textContent = `${settings.fontSize}px`;
    autoSaveDelay.value = settings.autoSaveDelay;
}

async function saveSettings() {
    settings.theme = themeSelect.value;
    settings.fontSize = parseInt(fontSizeRange.value);
    settings.autoSaveDelay = parseInt(autoSaveDelay.value);

    localStorage.setItem('app-settings', JSON.stringify(settings));
    applySettings();
    closeSettings();
}

async function handleChangeDirectory() {
    const newDir = await window.api.selectDirectory();
    if (newDir) {
        notesDirInput.value = newDir;
        // Refresh notes from new directory
        await loadNotes();
        // Reset editor
        activeNoteId = null;
        editorArea.classList.add('hidden');
        noNoteSelected.classList.remove('hidden');
    }
}

function openSettings() {
    settingsModal.classList.remove('hidden');
}

function closeSettings() {
    settingsModal.classList.add('hidden');
}

// --- Event Listeners ---

function setupEventListeners() {
    newNoteBtn.onclick = createNewNote;
    deleteNoteBtn.onclick = deleteActiveNote;
    
    searchInput.oninput = (e) => {
        filterByTag(selectedTag);
    };
    
    noteTitleInput.oninput = handleAutoSave;
    noteContentInput.oninput = handleAutoSave;
    noteTagsInput.oninput = handleAutoSave;
    
    previewToggleBtn.onclick = togglePreview;
    
    // Tab Key Support in Editor
    noteContentInput.onkeydown = (e) => {
        if (e.key === 'Tab') {
            e.preventDefault();
            const start = noteContentInput.selectionStart;
            const end = noteContentInput.selectionEnd;

            // Set textarea value to: text before caret + tab + text after caret
            noteContentInput.value = noteContentInput.value.substring(0, start) +
                "    " + noteContentInput.value.substring(end);

            // Put caret at right position
            noteContentInput.selectionStart = noteContentInput.selectionEnd = start + 4;
            handleAutoSave();
        }
    };
    
    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.key === 'n') {
            e.preventDefault();
            createNewNote();
        }
        if (e.ctrlKey && e.key === 'f') {
            e.preventDefault();
            searchInput.focus();
        }
        if (e.ctrlKey && e.key === 'b') {
            e.preventDefault();
            toggleFocusMode();
        }
    });

    closeBtn.onclick = () => window.api.closeWindow();
    minimizeBtn.onclick = () => window.api.minimizeWindow();
    maximizeBtn.onclick = () => window.api.maximizeWindow();

    // Settings
    settingsBtn.onclick = openSettings;
    closeSettingsBtn.onclick = closeSettings;
    saveSettingsBtn.onclick = saveSettings;
    changeDirBtn.onclick = handleChangeDirectory;

    // Actions
    exportPdfBtn.onclick = exportToPdf;
    copyNoteBtn.onclick = copyNoteToClipboard;
    focusToggleBtn.onclick = toggleFocusMode;
    previewToggleBtn.onclick = togglePreview;
    document.getElementById('refreshBtn').onclick = loadNotes;
    
    fontSizeRange.oninput = (e) => {
        fontSizeDisplay.textContent = `${e.target.value}px`;
    };

    // Close modal on escape
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !settingsModal.classList.contains('hidden')) {
            closeSettings();
        }
    });
}

// Start the app
init();
