const DiffMatchPatch = require('diff-match-patch');
const dmp = new DiffMatchPatch();

// Test the merge of simultaneous edits
function runSyncTest() {
  console.log('--- Starting Conflict Resolution Test ---');
  
  //  Initial State (Shared document)
  const initialContent = 'Hello World!\nWelcome to Teams Collab workspace.\nHave fun collaborating!';
  console.log('Initial Document:\n' + initialContent + '\n');
  
  //User A edits the document (Insert text at the top)
  const userAText = 'Teams Collab: Hello World!\nWelcome to Teams Collab workspace.\nHave fun collaborating!';
  
  // User B edits the document concurrently (Insert text at the bottom)
  const userBText = 'Hello World!\nWelcome to Teams Collab workspace.\nHave fun collaborating! Let\'s edit together.';
  
  // Calculate patches
  console.log('Calculating patches for User A...');
  const patchesA = dmp.patch_make(initialContent, userAText);
  
  console.log('Calculating patches for User B...');
  const patchesB = dmp.patch_make(initialContent, userBText);
  
  //Server receives A\'s patch first and applies it
  console.log('Applying User A\'s patch on server...');
  const [serverContentAfterA, resultsA] = dmp.patch_apply(patchesA, initialContent);
  const successA = resultsA.every(r => r === true);
  console.log(`User A patch success: ${successA}`);
  console.log(`Server document state: \n${serverContentAfterA}\n`);
  
  // Server receives B\'s patch (concurrently generated against initialContent)
  // and applies it to the updated server document
  console.log('Applying User B\'s patch on server...');
  const [serverContentFinal, resultsB] = dmp.patch_apply(patchesB, serverContentAfterA);
  const successB = resultsB.every(r => r === true);
  console.log(`User B patch success: ${successB}`);
  
  console.log('Final Merged Server Document:\n' + serverContentFinal + '\n');
  
  // Assertions
  const expectedText = 'Teams Collab: Hello World!\nWelcome to Teams Collab workspace.\nHave fun collaborating! Let\'s edit together.';
  if (serverContentFinal === expectedText) {
    console.log('✅ TEST PASSED: Simultaneous edits successfully merged!');
  } else {
    console.error('❌ TEST FAILED: Content mismatch.');
    console.error('Expected:', expectedText);
    console.error('Got:', serverContentFinal);
    process.exit(1);
  }
}

runSyncTest();
