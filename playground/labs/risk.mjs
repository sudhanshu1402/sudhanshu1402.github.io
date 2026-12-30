// https://github.com/sudhanshu1402/nocap/blob/be333eac6f77b9f42c8ace4cfea0c90c8e047db7/src/permission/riskClassifier.ts · MIT, see NOTICE.txt
const BASH_RULES = [
    {
        pattern: /\brm\b(?=[^|;&\n]*(?:^|\s)-[a-z-]*r)(?=[^|;&\n]*(?:^|\s)-[a-z-]*f)/i,
        level: 'high',
        reason: 'deletes files permanently - this cannot be undone',
        saferAlternative: 'move the files to trash instead?'
    },
    {
        pattern: /\bgit\s+push\b[^|;&]*(--force|-f\b)/,
        level: 'high',
        reason: 'force-pushes and can overwrite history on the remote'
    },
    {
        pattern: /\bgit\s+reset\s+--hard\b/,
        level: 'high',
        reason: 'discards uncommitted changes permanently'
    },
    {
        pattern: /\bgit\s+clean\b[^|;&\n]*(?:^|\s)-[a-z-]*f/i,
        level: 'high',
        reason: 'deletes untracked files permanently'
    },
    {
        pattern: /\bdrop\s+(table|database)\b/i,
        level: 'high',
        reason: 'permanently deletes data in a database'
    },
    {
        pattern: /\bmkfs\b|\bdd\s+if=|>\s*\/dev\/(sd|nvme|disk)/i,
        level: 'high',
        reason: 'can destroy data on a disk'
    },
    {
        pattern: /\bnpm\s+publish\b|\byarn\s+publish\b|\bpnpm\s+publish\b/,
        level: 'high',
        reason: 'publishes a package publicly - hard to fully undo'
    },
    {
        pattern: /\bcurl\b.*\|\s*(sh|bash)\b|\bwget\b.*\|\s*(sh|bash)\b/,
        level: 'high',
        reason: 'downloads and runs a script from the internet'
    },
    {
        pattern: /\brm\b/,
        level: 'medium',
        reason: 'deletes one or more files'
    },
    {
        pattern: /\bgit\s+push\b/,
        level: 'medium',
        reason: 'uploads local commits to a remote repository'
    },
    {
        pattern: /\bsudo\b/,
        level: 'medium',
        reason: 'runs with elevated system privileges'
    }
];
const LEVEL_RANK = {
    low: 0,
    medium: 1,
    high: 2
};
function classifyBash(command) {
    let worst;
    for (const rule of BASH_RULES){
        if (!rule.pattern.test(command)) continue;
        if (!worst || LEVEL_RANK[rule.level] > LEVEL_RANK[worst.level]) worst = rule;
    }
    if (!worst) return {
        level: 'medium',
        reason: 'runs a command on your computer'
    };
    return {
        level: worst.level,
        reason: worst.reason,
        saferAlternative: worst.saferAlternative
    };
}
const TOOL_RISK = {
    Read: {
        level: 'low',
        reason: 'only reads a file'
    },
    Glob: {
        level: 'low',
        reason: 'only lists files'
    },
    Grep: {
        level: 'low',
        reason: 'only searches file contents'
    },
    LS: {
        level: 'low',
        reason: 'only lists a folder'
    },
    NotebookRead: {
        level: 'low',
        reason: 'only reads a notebook'
    },
    WebSearch: {
        level: 'low',
        reason: 'only searches the web'
    },
    WebFetch: {
        level: 'low',
        reason: 'only reads a web page'
    },
    TodoWrite: {
        level: 'low',
        reason: 'only updates the in-app task list'
    },
    Write: {
        level: 'medium',
        reason: 'creates or overwrites a file'
    },
    Edit: {
        level: 'medium',
        reason: 'changes the contents of a file'
    },
    MultiEdit: {
        level: 'medium',
        reason: 'changes the contents of a file'
    },
    NotebookEdit: {
        level: 'medium',
        reason: 'changes a notebook cell'
    }
};
export function classifyRisk(toolName, input) {
    if (toolName === 'Bash') {
        const command = typeof input.command === 'string' ? input.command : '';
        return classifyBash(command);
    }
    if (toolName.startsWith('mcp__')) {
        return {
            level: 'medium',
            reason: 'performs an action via a connected tool'
        };
    }
    return TOOL_RISK[toolName] ?? {
        level: 'medium',
        reason: 'performs an action Claude requested'
    };
}
