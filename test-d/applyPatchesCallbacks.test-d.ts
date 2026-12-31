import {expectError} from 'tsd';
import {applyPatches} from '../libesm/index.js';

declare const files: Map<string | undefined, string>;

applyPatches('', {
    loadFile(patch, callback) {
        callback(`No such file: ${patch.oldFileName}`);
        callback(undefined, 'contents');

        // Without an error, applyPatches needs the file's contents
        expectError(callback());
        expectError(callback(undefined, files.get(patch.oldFileName)));
    },
    patched(patch, patchedContent, callback) {
        callback(`Failed to apply patch to ${patch.oldFileName}`);
        callback();
    },
    complete() {}
});

// Callback types spelled out with every parameter required are still accepted
applyPatches('', {
    loadFile: (patch, callback: (err: any, data: string) => void) => callback(undefined, ''),
    patched: (patch, patchedContent, callback: (err: any) => void) => callback(undefined),
    complete: () => {}
});
