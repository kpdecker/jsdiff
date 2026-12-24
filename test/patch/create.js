import {diffWords} from 'diff';
import {createPatch, createTwoFilesPatch, FILE_HEADERS_ONLY, formatPatch, INCLUDE_HEADERS, OMIT_HEADERS, structuredPatch} from '../../libesm/patch/create.js';
import {parsePatch} from '../../libesm/patch/parse.js';
import {applyPatch} from '../../libesm/patch/apply.js';

import {expect} from 'chai';

const VERBOSE = false;
function log() {
  // eslint-disable-next-line no-console
  VERBOSE && console.log.apply(console, arguments);
}

describe('patch/create', function() {
  describe('#createPatch', function() {
    it('should handle files with the last line changed', function() {
      expect(createPatch('test', 'line2\nline3\nline5\n', 'line2\nline3\nline4\nline5\n', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,3 +1,4 @@\n'
        + ' line2\n'
        + ' line3\n'
        + '+line4\n'
        + ' line5\n');

      expect(createPatch('test', 'line2\nline3\nline4\n', 'line2\nline3\nline4\nline5\n', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,3 +1,4 @@\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '+line5\n');

      expect(createPatch('test', 'line1\nline2\nline3\nline4\n', 'line1\nline2\nline3\nline44\n', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,4 +1,4 @@\n'
        + ' line1\n'
        + ' line2\n'
        + ' line3\n'
        + '-line4\n'
        + '+line44\n');

      expect(createPatch('test', 'line1\nline2\nline3\nline4\n', 'line1\nline2\nline3\nline44\nline5\n', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,4 +1,5 @@\n'
        + ' line1\n'
        + ' line2\n'
        + ' line3\n'
        + '-line4\n'
        + '+line44\n'
        + '+line5\n');
    });

    it('should output "no newline" at end of file message on new missing nl', function() {
      expect(createPatch('test', 'line1\nline2\nline3\nline4\n', 'line1\nline2\nline3\nline4', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,4 +1,4 @@\n'
        + ' line1\n'
        + ' line2\n'
        + ' line3\n'
        + '-line4\n'
        + '+line4\n'
        + '\\ No newline at end of file\n');
    });

    it('should output "no newline" at end of file message on old missing nl', function() {
      expect(createPatch('test', 'line1\nline2\nline3\nline4', 'line1\nline2\nline3\nline4\n', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,4 +1,4 @@\n'
        + ' line1\n'
        + ' line2\n'
        + ' line3\n'
        + '-line4\n'
        + '\\ No newline at end of file\n'
        + '+line4\n');
    });

    it('should output "no newline" at end of file message on both missing nl', function() {
      expect(createPatch('test', 'line1\nline2\nline3\nline4', 'line1\nline2\nline3\nline44', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,4 +1,4 @@\n'
        + ' line1\n'
        + ' line2\n'
        + ' line3\n'
        + '-line4\n'
        + '\\ No newline at end of file\n'
        + '+line44\n'
        + '\\ No newline at end of file\n');
    });

    it('should get the "No newline" position right in the case from https://github.com/kpdecker/jsdiff/issues/531', function() {
      const oldContent = '1st line.\n2nd line.\n3rd line.';
      const newContent = 'Z11 thing.\nA New thing.\n2nd line.\nNEW LINE.\n3rd line.\n\nSOMETHING ELSE.';

      const diff = createPatch(
        'a.txt',
        oldContent,
        newContent,
        undefined,
        undefined,
        { context: 3 }
      );

      expect(diff).to.equal(
        'Index: a.txt\n'
        + '===================================================================\n'
        + '--- a.txt\n'
        + '+++ a.txt\n'
        + '@@ -1,3 +1,7 @@\n'
        + '-1st line.\n'
        + '+Z11 thing.\n'
        + '+A New thing.\n'
        + ' 2nd line.\n'
        + '-3rd line.\n'
        + '\\ No newline at end of file\n'
        + '+NEW LINE.\n'
        + '+3rd line.\n'
        + '+\n'
        + '+SOMETHING ELSE.\n'
        + '\\ No newline at end of file\n'
      );
    });

    it('should output "no newline" at end of file message on context missing nl', function() {
      expect(createPatch('test', 'line11\nline2\nline3\nline4', 'line1\nline2\nline3\nline4', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,4 +1,4 @@\n'
        + '-line11\n'
        + '+line1\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + '\\ No newline at end of file\n');
    });

    it('should output no "no newline" at end of file message on empty file', function() {
      expect(createPatch('test', '', 'line1\nline2\nline3\nline4', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -0,0 +1,4 @@\n'
        + '+line1\n'
        + '+line2\n'
        + '+line3\n'
        + '+line4\n'
        + '\\ No newline at end of file\n');

      expect(createPatch('test', 'line1\nline2\nline3\nline4', '', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,4 +0,0 @@\n'
        + '-line1\n'
        + '-line2\n'
        + '-line3\n'
        + '-line4\n'
        + '\\ No newline at end of file\n');
    });

    it('should not output no newline at end of file message when eof outside hunk', function() {
      expect(createPatch('test', 'line11\nline2\nline3\nline4\nline4\nline4\nline4', 'line1\nline2\nline3\nline4\nline4\nline4\nline4', 'header1', 'header2')).to.equal(
        'Index: test\n'
        + '===================================================================\n'
        + '--- test\theader1\n'
        + '+++ test\theader2\n'
        + '@@ -1,5 +1,5 @@\n'
        + '-line11\n'
        + '+line1\n'
        + ' line2\n'
        + ' line3\n'
        + ' line4\n'
        + ' line4\n');
    });

    it('should diff large content blocks', function() {
      let random = 42;
      const mult = 134775813,
            range = Math.pow(2, 32);
      function nextRandom() {
        random = ((random * mult) + 1) % range;
        return random;
      }
      const largeTest = '.hbh9asgiidc {ehaahc9:ses;bhg9hc:ses;idgaag-hi9aa:cdca;ihgd9gdgca-gdadg:ighchehgaci;ggghdg:edhciag;daagsada:ahhhiaa;ahai7:hgid;}.hbh9asgiidc.hchgihaa {ggghdg:hgid;}.igiidchbh9ah {ihgd9gdgca-hbh9a:gga('
        + 'hbh9ah/igiidcfhbh9ah.9hs);ihgd9gdgca-gaeahi:cd-gaeahi;7ah97i:7des;bhg9hc-gh97i:ses;ahai7:7des;ihgd9gdgca-edhhihdc:ses ses;}.igiidcfgde9 {ihgd9gdgca-edhhihdc:ses ses;}.bdghadaag .igiidcfgde9 {ihgd9gdgc'
        + 'a-edhhihdc:-7des ses;}.hchgihaa .igiidcfgde9 {ihgd9gdgca-edhhihdc:-dses ses;}.igiidcfaaaaia {ihgd9gdgca-edhhihdc:-bdes ses;}.bdghadaag .igiidcfaaaaia {ihgd9gdgca-edhhihdc:-9sses ses;}.hchgihaa .igiidc'
        + 'faaaaia {ihgd9gdgca-edhhihdc:-97des ses;}.igiidcfadacadha {ihgd9gdgca-edhhihdc:-9dses ses;}.bdghadaag .igiidcfadacadha {ihgd9gdgca-edhhihdc:-9bdes ses;}.hchgihaa .igiidcfadacadha {ihgd9gdgca-edhhihdc:'
        + '-7sses ses;}.igiidcfabhha {ihgd9gdgca-edhhihdc:-77des ses;}.bdghadaag .igiidcfabhha {ihgd9gdgca-edhhihdc:-7dses ses;}.hchgihaa .igiidcfabhha {ihgd9gdgca-edhhihdc:-7bdes ses;}.igiidcfbdaa {ihgd9gdgca-e'
        + 'dhhihdc:-d7des ses;}.bdghadaag .igiidcfbdaa {ihgd9gdgca-edhhihdc:-ddses ses;}.hchgihaa .igiidcfbdaa {ihgd9gdgca-edhhihdc:-dbdes ses;}.igiidcfcaasdaaag {ihgd9gdgca-edhhihdc:-abdes ses;}.bdghadaag .igii'
        + 'dcfcaasdaaag {ihgd9gdgca-edhhihdc:-bsses ses;}.hchgihaa .igiidcfcaasdaaag {ihgd9gdgca-edhhihdc:-b7des ses;}.igiidcfgachba {ihgd9gdgca-edhhihdc:-dbdes ses;}.bdghadaag .igiidcfgachba {ihgd9gdgca-edhhihd'
        + 'c:-9ssses ses;}.hchgihaa .igiidcfgachba {ihgd9gdgca-edhhihdc:-9s7des ses;}.igiidcfghh {ihgd9gdgca-edhhihdc:-9sdses ses;}.bdghadaag .igiidcfghh {ihgd9gdgca-edhhihdc:-9sbdes ses;}.hchgihaa .igiidcfghh {'
        + 'ihgd9gdgca-edhhihdc:-99sses ses;}.igiidcfh7hga {ihgd9gdgca-edhhihdc:-97bdes ses;}.bdghadaag .igiidcfh7hga {ihgd9gdgca-edhhihdc:-9hsses ses;}.hchgihaa .igiidcfh7hga {ihgd9gdgca-edhhihdc:-9h7des ses;}.i'
        + 'giidcfgeadha {ihgd9gdgca-edhhihdc:-9hdses ses;}.bdghadaag .igiidcfgeadha {ihgd9gdgca-edhhihdc:-9hbdes ses;}.hchgihaa .igiidcfgeadha {ihgd9gdgca-edhhihdc:-9gsses ses;}.igiidcfaaisdaaag {ihgd9gdgca-edhh'
        + 'ihdc:-9dsses ses;}.bdghadaag .igiidcfaaisdaaag {ihgd9gdgca-edhhihdc:-9d7des ses;}.hchgihaa .igiidcfaaisdaaag {ihgd9gdgca-edhhihdc:-9ddses ses;}.igiidcfabei9ighh7 {ihgd9gdgca-edhhihdc:-hsses ses;}.bdgh'
        + 'adaag .igiidcfabei9ighh7 {ihgd9gdgca-edhhihdc:-h7des ses;}.hchgihaa .igiidcfabei9ighh7 {ihgd9gdgca-edhhihdc:-hdses ses;}.igiidcfadgd {ihgd9gdgca-edhhihdc:-hbdes ses;}.bdghadaag .igiidcfadgd {ihgd9gdgc'
        + 'a-edhhihdc:-gsses ses;}.hchgihaa .igiidcfadgd {ihgd9gdgca-edhhihdc:-g7des ses;}.igiidcfbhch9a {ihgd9gdgca-edhhihdc:-gdses ses;}.bdghadaag .igiidcfbhch9a {ihgd9gdgca-edhhihdc:-gbdes ses;}.hchgihaa .igi'
        + 'idcfbhch9a {ihgd9gdgca-edhhihdc:-dsses ses;}.igiidcfcaaahdh {ihgd9gdgca-edhhihdc:-bdses ses;}.bdghadaag .igiidcfcaaahdh {ihgd9gdgca-edhhihdc:-bbdes ses;}.hchgihaa .igiidcfcaaahdh {ihgd9gdgca-edhhihdc:'
        + '-csses ses;}.igiidcfhhaahahgg7gahgaih {ihgd9gdgca-edhhihdc:-97sses ses;}.bdghadaag .igiidcfhhaahahgg7gahgaih {ihgd9gdgca-edhhihdc:-977des ses;}.hchgihaa .igiidcfhhaahahgg7gahgaih {ihgd9gdgca-edhhihdc:'
        + '-97dses ses;}.igiidcfhhaahahgg7 {ihgd9gdgca-edhhihdc:-997des ses;}.bdghadaag .igiidcfhhaahahgg7 {ihgd9gdgca-edhhihdc:-99dses ses;}.hchgihaa .igiidcfhhaahahgg7 {ihgd9gdgca-edhhihdc:-99bdes ses;}.igiidc'
        + 'fcaaidddbhgd {ihgd9gdgca-edhhihdc:-asses ses;}.bdghadaag .igiidcfcaaidddbhgd {ihgd9gdgca-edhhihdc:-a7des ses;}.hchgihaa .igiidcfcaaidddbhgd {ihgd9gdgca-edhhihdc:-adses ses;}.igiidcfdeac {ihgd9gdgca-ed'
        + 'hhihdc:-c7des ses;}.bdghadaag .igiidcfdeac {ihgd9gdgca-edhhihdc:-cdses ses;}.hchgihaa .igiidcfdeac {ihgd9gdgca-edhhihdc:-cbdes ses;}.igiidcfdaagaghia {ihgd9gdgca-edhhihdc:-9hdses ses;}.bdghadaag .igii'
        + 'dcfdaagaghia {ihgd9gdgca-edhhihdc:-9hbdes ses;}.hchgihaa .igiidcfdaagaghia {ihgd9gdgca-edhhihdc:-9gsses ses;}.igiidcfahaa {ihgd9gdgca-edhhihdc:-9g7des ses;}.bdghadaag .igiidcfahaa {ihgd9gdgca-edhhihdc'
        + ':-9gdses ses;}.hchgihaa .igiidcfahaa {ihgd9gdgca-edhhihdc:-9gbdes ses;}.igiidcfih9 {ihgd9gdgca-edhhihdc:-9dbdes ses;}.bdghadaag .igiidcfih9 {ihgd9gdgca-edhhihdc:-9asses ses;}.hchgihaa .igiidcfih9 {ihg'
        + 'd9gdgca-edhhihdc:-9a7des ses;}.igiidcfhgihgghia {ihgd9gdgca-edhhihdc:-9b7des ses;}.bdghadaag .igiidcfhgihgghia {ihgd9gdgca-edhhihdc:-9bdses ses;}.hchgihaa .igiidcfhgihgghia {ihgd9gdgca-edhhihdc:-9bbde'
        + 's ses;}.igiidcfhgeaggaaa {ihgd9gdgca-edhhihdc:-9csses ses;}.bdghadaag .igiidcfhgeaggaaa {ihgd9gdgca-edhhihdc:-9c7des ses;}.hchgihaa .igiidcfhgeaggaaa {ihgd9gdgca-edhhihdc:-9cdses ses;}.igiidcfggahiaha'
        + 'ghah {ihgd9gdgca-edhhihdc:-9csses ses;}.bdghadaag .igiidcfggahiahaghah {ihgd9gdgca-edhhihdc:-9c7des ses;}.hchgihaa .igiidcfggahiahaghah {ihgd9gdgca-edhhihdc:-9cdses ses;}.igiidcfggahiagagdgaghia9dg9 {'
        + 'ihgd9gdgca-edhhihdc:-9cbdes ses;}.bdghadaag .igiidcfggahiagagdgaghia9dg9 {ihgd9gdgca-edhhihdc:-9dsses ses;}.hchgihaa .igiidcfggahiagagdgaghia9dg9 {ihgd9gdgca-edhhihdc:-9d7des ses;}.igiidcfggahiagagdga'
        + 'sdaaag {ihgd9gdgca-edhhihdc:-9ddses ses;}.bdghadaag .igiidcfggahiagagdgasdaaag {ihgd9gdgca-edhhihdc:-9dbdes ses;}.hchgihaa .igiidcfggahiagagdgasdaaag {ihgd9gdgca-edhhihdc:-7ssses ses;}.igiidcfggahiaga'
        + 'gdga {ihgd9gdgca-edhhihdc:-7s7des ses;}.bdghadaag .igiidcfggahiagagdga {ihgd9gdgca-edhhihdc:-7sdses ses;}.hchgihaa .igiidcfggahiagagdga {ihgd9gdgca-edhhihdc:-7sbdes ses;}.igiidcfggahiae79hhghagagdga {'
        + 'ihgd9gdgca-edhhihdc:-79bdes ses;}.bdghadaag .igiidcfggahiae79hhghagagdga {ihgd9gdgca-edhhihdc:-77sses ses;}.hchgihaa .igiidcfggahiae79hhghagagdga {ihgd9gdgca-edhhihdc:-777des ses;}.igiidcfbhdagagdga {'
        + 'ihgd9gdgca-edhhihdc:-77dses ses;}.bdghadaag .igiidcfbhdagagdga {ihgd9gdgca-edhhihdc:-77bdes ses;}.hchgihaa .igiidcfbhdagagdga {ihgd9gdgca-edhhihdc:-7hsses ses;}.igiidcfggahiagagdgaaaghhdc {ihgd9gdgca-'
        + 'edhhihdc:-79sses ses;}.bdghadaag .igiidcfggahiagagdgaaaghhdc {ihgd9gdgca-edhhihdc:-797des ses;}.hchgihaa .igiidcfggahiagagdgaaaghhdc {ihgd9gdgca-edhhihdc:-79dses ses;}.igiidcfgaea9abhha {ihgd9gdgca-ed'
        + 'hhihdc:-7h7des ses;}.bdghadaag .igiidcfgaea9abhha {ihgd9gdgca-edhhihdc:-7hdses ses;}.hchgihaa .igiidcfgaea9abhha {ihgd9gdgca-edhhihdc:-7hbdes ses;}.igiidcfsdgahgaabhha {ihgd9gdgca-edhhihdc:-9b7des ses'
        + ';}.bdghadaag .igiidcfsdgahgaabhha {ihgd9gdgca-edhhihdc:-9bdses ses;}.hchgihaa .igiidcfsdgahgaabhha {ihgd9gdgca-edhhihdc:-9bbdes ses;}.igiidcfegiihgdabhha {ihgd9gdgca-edhhihdc:-7d7des ses;}.bdghadaag .'
        + 'igiidcfegiihgdabhha {ihgd9gdgca-edhhihdc:-7ddses ses;}.hchgihaa .igiidcfegiihgdabhha {ihgd9gdgca-edhhihdc:-7dbdes ses;}.igiidcfhhaa {ihgd9gdgca-edhhihdc:-7a7des ses;}.bdghadaag .igiidcfhhaa {ihgd9gdgc'
        + 'a-edhhihdc:-7adses ses;}.hchgihaa .igiidcfhhaa {ihgd9gdgca-edhhihdc:-7abdes ses;}.igiidcfhhaa {ihgd9gdgca-edhhihdc:-7a7des ses;}.bdghadaag .igiidcfhhaa {ihgd9gdgca-edhhihdc:-7adses ses;}.hchgihaa .igi'
        + 'idcfhhaa {ihgd9gdgca-edhhihdc:-7abdes ses;}.igiidcfaahi {ihgd9gdgca-edhhihdc:-h9shes ses;}.bdghadaag .igiidcfaahi {ihgd9gdgca-edhhihdc:-h97ces ses;}.hchgihaa .igiidcfaahi {ihgd9gdgca-edhhihdc:-h9dhes '
        + 'ses;}.igiidcfhaagdaa {ihgd9gdgca-edhhihdc:-h9bces ses;}.bdghadaag .igiidcfhaagdaa {ihgd9gdgca-edhhihdc:-h7shes ses;}.hchgihaa .igiidcfhaagdaa {ihgd9gdgca-edhhihdc:-h77ces ses;}.igiidcfcaagdcihgi {ihgd'
        + '9gdgca-edhhihdc:-h7dhes ses;}.bdghadaag .igiidcfcaagdcihgi {ihgd9gdgca-edhhihdc:-h7bces ses;}.hchgihaa .igiidcfcaagdcihgi {ihgd9gdgca-edhhihdc:-hhshes ses;}.igiidcfcaa9gdge {ihgd9gdgca-edhhihdc:-hh7ce'
        + 's ses;}.bdghadaag .igiidcfcaa9gdge {ihgd9gdgca-edhhihdc:-hhdhes ses;}.hchgihaa .igiidcfcaa9gdge {ihgd9gdgca-edhhihdc:-hhbces ses;}.igiidcf7aae {ihgd9gdgca-edhhihdc:-hgshes ses;}.bdghadaag .igiidcf7aae'
        + ' {ihgd9gdgca-edhhihdc:-hg7ces ses;}.igiidcfagdebacg {ihgd9gdgca-edhhihdc:-hscces ses;ahai7:9ges;}.bdghadaag .igiidcfagdebacg {ihgd9gdgca-edhhihdc:-hsbges ses;}.hchgihaa .igiidcfagdebacg {ihgd9gdgca-ed'
        + 'hhihdc:-hscces ses;}.igiidcfighchsaghc {ihgd9gdgca-edhhihdc:-7bbdes ses;}.bdghadaag .igiidcfighchsaghc {ihgd9gdgca-edhhihdc:-7csses ses;}.hchgihaa .igiidcfighchsaghc {ihgd9gdgca-edhhihdc:-7c7des ses;}'
        + '.igiidcfhihgiadgdsada {ihgd9gdgca-edhhihdc:-hgdhes ses;}.bdghadaag .igiidcfhihgiadgdsada {ihgd9gdgca-edhhihdc:-hgbces ses;}.hchgihaa .igiidcfhihgiadgdsada {ihgd9gdgca-edhhihdc:-hdshes ses;}.igiidcfgas'
        + 'gah7 {ihgd9gdgca-edhhihdc:-hd7ces ses;}.bdghadaag .igiidcfgasgah7 {ihgd9gdgca-edhhihdc:-hddhes ses;}.hchgihaa .igiidcfgasgah7 {ihgd9gdgca-edhhihdc:-hdbces ses;}.igiidcfgadhaagdeids {ihgd9gdgca-edhhihd'
        + 'c:-hashes ses;}.bdghadaag .igiidcfgadhaagdeids {ihgd9gdgca-edhhihdc:-ha7ces ses;}.hchgihaa .igiidcfgadhaagdeids {ihgd9gdgca-edhhihdc:-hadhes ses;}.igiidcfdeacagdeids {ihgd9gdgca-edhhihdc:-habces ses;}'
        + '.bdghadaag .igiidcfdeacagdeids {ihgd9gdgca-edhhihdc:-hbshes ses;}.hchgihaa .igiidcfdeacagdeids {ihgd9gdgca-edhhihdc:-hb7ces ses;}.igiidcfcaaagdeids {ihgd9gdgca-edhhihdc:-hbdges ses;}.bdghadaag .igiidc'
        + 'fcaaagdeids {ihgd9gdgca-edhhihdc:-hbbdes ses;}.hchgihaa .igiidcfcaaagdeids {ihgd9gdgca-edhhihdc:-hcsges ses;}.igiidcfighh7gahidga {ihgd9gdgca-edhhihdc:-hc7des ses;}.bdghadaag .igiidcfighh7gahidga {ihg'
        + 'd9gdgca-edhhihdc:-hcdges ses;}.hchgihaa .igiidcfighh7gahidga {ihgd9gdgca-edhhihdc:-hcbdes ses;}.hgdchbh9ah {ihgd9gdgca-hbh9a:gga(hbh9ah/hgdcfhbh9ah.9hs);ihgd9gdgca-gaeahi:cd-gaeahi;7ah97i:77es;ahca-7a'
        + 'h97i:77es;bhg9hc-gh97i:ses;ahai7:7des;ihgd9gdgca-edhhihdc:ses ses;}.hgdcfidddbhgdggggaci {ihgd9gdgca-edhhihdc:-ses ses;}.hgdcfidddbhgdggggacif7daag {ihgd9gdgca-edhhihdc:-7des ses;}.hgdcfidddbhgdggggac'
        + 'ifhchgihaa {ihgd9gdgca-edhhihdc:-dses ses;}.hgdcfasehca {ihgd9gdgca-edhhihdc:-bdes ses;}.hgdcfasehcaf7daag {ihgd9gdgca-edhhihdc:-9sses ses;}.hgdcfbhch9aggggaci {ihgd9gdgca-edhhihdc:-97des ses;}.hgdcfb'
        + 'hch9aggggacif7daag {ihgd9gdgca-edhhihdc:-9dses ses;}.hgdcfbhch9aggggacifhchgihaa {ihgd9gdgca-edhhihdc:-9bges ses;}.hgdcfgasgah7ggggaci {ihgd9gdgca-edhhihdc:-7sses ses;}.hgdcfgasgah7ggggacifhchgihaa {i'
        + 'hgd9gdgca-edhhihdc:-ah9es ses;}.hgdcfgasgah7ggggacif7daag {ihgd9gdgca-edhhihdc:-77des ses;}.hgdcfidddbhgdh {ahai7:7ses;ihgd9gdgca-edhhihdc:-7dses ses;}.hgdcfidddbhgdhf7daag {ahai7:7ses;ihgd9gdgca-edhh'
        + 'ihdc:-7bses ses;}.hgdcfge {ahai7:7ses;ihgd9gdgca-edhhihdc:-7cdes ses;}.hgdcfgef7daag {ahai7:7ses;ihgd9gdgca-edhhihdc:-hsdes ses;}.hgdcfgefhchgihaa {ahai7:7ses;ihgd9gdgca-edhhihdc:-h7des ses;}.hgdcfhah'
        + 'gg7 {ihgd9gdgca-edhhihdc:-hgdes ses;}.hgdcfhahgg7fhchgihaa {ihgd9gdgca-edhhihdc:-asaes ses;}.hgdcfhahgg7f7daag {ihgd9gdgca-edhhihdc:-hbges ses;}.hgdcfgdaaheha {ihgd9gdgca-edhhihdc:-gaaes ses;}.hgdcfgd'
        + 'aahehaf7daag {ihgd9gdgca-edhhihdc:-gd9es ses;}.hgdcfaggdg {ihgd9gdgca-edhhihdc:-g9hes ses;7ah97i:9ges;}.hgdcf7aae {ihgd9gdgca-edhhihdc:-gh9es ses;7ah97i:9ces;}.hgdcfhcsd {ihgd9gdgca-edhhihdc:-ggdes se'
        + 's;7ah97i:9ges;}.hgdcfgddisdaaag {ihgd9gdgca-edhhihdc:-gades ses;7ah97i:7ses;}.hgdcfihgd {ihgd9gdgca-edhhihdc:-d9aes ses;ahai7 :7ses;}.hgdcfihgdf7daag {ihgd9gdgca-edhhihdc:-dhaes ses;ahai7 :7ses;}.hgdc'
        + 'fgadhafhahgg7 {ihgd9gdgca-edhhihdc:-ddaes ses;ahai7 :7des;}.hgdcfgadhafhahgg7f7daag {ihgd9gdgca-edhhihdc:-dc9es ses;ahai7:7des;}.gbhgdc {ihgd9gdgca-hbh9a:gga(hbh9ah/hgdchfaf.9hs);ihgd9gdgca-gaeahi:cd-'
        + 'gaeahi;7ah97i:7ses;bhg9hc-gh97i:ses;aagihgha-hah9c:bhaaaa;ahai7:7ses;ihgd9gdgca-edhhihdc:ses ses;}.haghah {ihgd9gdgca-edhhihdc:-ses ses;}.gagfghia9dg9 {ihgd9gdgca-edhhihdc:-7ses ses;}.gagfsdaaag {ihgd'
        + '9gdgca-edhhihdc:-gses ses;}.gagfsdaaagfhahhifsa {ihgd9gdgca-edhhihdc:-9gses ses;}.gagfsdaaagfahhedhaa {ihgd9gdgca-edhhihdc:-9ases ses;}.gagfsdaaagfsgd7ac {ihgd9gdgca-edhhihdc:-97ses ses;}.gagdgafe79hh'
        + 'gha {ihgd9gdgca-edhhihdc:-9sses ses;}.gagdgafabhha {ihgd9gdgca-edhhihdc:-cses ses;}.gagdga {ihgd9gdgca-edhhihdc:-ases ses;}.gagdgafhahhifsa {ihgd9gdgca-edhhihdc:-7sses ses;}.gagdgafahhedhaa {ihgd9gdgc'
        + 'a-edhhihdc:-77ses ses;}.gagdgafsgd7ac {ihgd9gdgca-edhhihdc:-9cses ses;}.gbhgdc {ihgd9gdgca-hbh9a:gga(hbh9ah/hgdchfaf.9hs);ihgd9gdgca-gaeahi:cd-gaeahi;7ah97i:7ses;bhg9hc-gh97i:ses;aagihgha-hah9c:bhaaaa'
        + ';ahai7:7ses;ihgd9gdgca-edhhihdc:ses ses;}.haghah {ihgd9gdgca-edhhihdc:-ses ses;}.gagfghia9dg9 {ihgd9gdgca-edhhihdc:-7ses ses;}.gagfsdaaag {ihgd9gdgca-edhhihdc:-gses ses;}.gagfsdaaagfhahhifsa {ihgd9gdg'
        + 'ca-edhhihdc:-9gses ses;}.gagfsdaaagfahhedhaa {ihgd9gdgca-edhhihdc:-9ases ses;}.gagfsdaaagfsgd7ac {ihgd9gdgca-edhhihdc:-97ses ses;}.gagdgafe79hhgha {ihgd9gdgca-edhhihdc:-9sses ses;}.gagdgafabhha {ihgd9'
        + 'gdgca-edhhihdc:-cses ses;}.gagdga {ihgd9gdgca-edhhihdc:-ases ses;}.gagdgafhahhifsa {ihgd9gdgca-edhhihdc:-7sses ses;}.gagdgafahhedhaa {ihgd9gdgca-edhhihdc:-77ses ses;}.gagdgafsgd7ac {ihgd9gdgca-edhhihd'
        + 'c:-9cses ses;}.shaahgdc {ihgd9gdgca-hbh9a:gga(hbh9ah/gdcghiachihdc.9hs);ihgd9gdgca-gaeahi:cd-gaeahi;7ah97i:7ses;bhg9hc-gh97i:ses;aagihgha-hah9c:bhaaaa;ahai7:7ses;ihgd9gdgca-edhhihdc:ses ses;}.shaa{ihg'
        + 'd9gdgca-edhhihdc:ses ses;}.shaafhggdihi{ihgd9gdgca-edhhihdc:-7ses ses;}.shaafheeaa{ihgd9gdgca-edhhihdc:-gses ses;}.shaafheeahghihdc{ihgd9gdgca-edhhihdc:-ases ses;}.shaafhgahd{ihgd9gdgca-edhhihdc:-cses'
        + ' ses;}.shaafasgaa{ihgd9gdgca-edhhihdc:-9sses ses;}.shaaf7iba{ihgd9gdgca-edhhihdc:-97ses ses;}.shaafhbh9a{ihgd9gdgca-edhhihdc:-9gses ses;}.shaafghah{ihgd9gdgca-edhhihdc:-9ases ses;}.shaafghahhgghei{ihg'
        + 'd9gdgca-edhhihdc:-9cses ses;}.shaafbhadga{ihgd9gdgca-edhhihdc:-7sses ses;}.shaafeei{ihgd9gdgca-edhhihdc:-77ses ses;}.shaafegdgagi{ihgd9gdgca-edhhihdc:-7gses ses;}.shaaffghgdihba{ihgd9gdgca-edhhihdc:-7'
        + 'ases ses;}.shaafiasi{ihgd9gdgca-edhhihdc:-7cses ses;}.shaafahaad{ihgd9gdgca-edhhihdc:-hsses ses;}.ahdh{ihgd9gdgca-edhhihdc:-hcses ses;}.shaafsba{ihgd9gdgca-edhhihdc:-h7ses ses;}.shaaf7he{ihgd9gdgca-ed'
        + 'hhihdc:-hgses ses;}.sdaaag{ihgd9gdgca-edhhihdc:-hases ses;}.shaafagdeids {ihgd9gdgca-edhhihdc:-gsses ses;}.aaaaiafhbhaa{ihgd9gdgca-edhhihdc:-ggses ses;ggghdg:edhciag;}.egiahgfh7hga{ihgd9gdgca-edhhihdc'
        + ':-gases ses;}.h7hga{ihgd9gdgca-edhhihdc:-gcses ses;}.eghahia{ihgd9gdgca-edhhihdc:-dsses ses;}.gddisdaaag{ihgd9gdgca-edhhihdc:-dcses ses;}.adacfhggda{ihgd9gdgca-edhhihdc:-a77es ses;ahai7:9ces;}.7aae{ih'
        + 'gd9gdgca-edhhihdc:-agses ses;}.ighh7 {ihgd9gdgca-edhhihdc:-acses ses;}.hggdafgh97i {ihgd9gdgca-edhhihdc:-bs7es ses;ahai7:9ces;}.igahagggbih {a7hia-hehga:cdaghe;}.igahagggbih .igahagggbihfgddi {aagihgh'
        + 'a-hah9c:bhaaaa;ehaahc9:s;}.igahagggbih .igahagggbihfhggda {aagihgha-hah9c:bhaaaa;ehaahc9-aasi:7es;}.igahagggbih .igahagggbihfahgchba {aagihgha-hah9c:bhaaaa;ehaahc9-aasi:7es;sdci-shbha9:aghha,aaaaaihgh'
        + ',hhch-haghs;sdci-hh7a:9ab;}.igahagggbih .igahagggbihfahgchba hcegi {ihgd9gdgca:ighchehgaci;idgaag:cdca;ehaahc9:ses;bhg9hc:ses;ahai7:9ss%;}a {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;}a:ahcd {iasi'
        + '-aagdghihdc:cdca;gdadg:#ssssss;}a:ahhhiaa {iasi-aagdghihdc:cdca;gdadg:#ssssss;}a:hgihaa {iasi-aagdghihdc:cdca;gdadg:#ssssss;}a:ahcd.iddaihgfigiidcfahcd {iasi-aagdghihdc:cdca;gdadg:#ssssss;}a:ahhhiaa.i'
        + 'ddaihgfigiidcfahcd  {iasi-aagdghihdc:cdca;gdadg:#ssssss;}a:hgihaa.iddaihgfigiidcfahcd  {iasi-aagdghihdc:cdca;gdadg:#ssssss;}a:7daag.iddaihgfigiidcfahcd  {iasi-aagdghihdc:cdca;gdadg:#ggbggg;ggghdg:edhc'
        + 'iag;}a:ahcd.aaaaa9fiasi {iasi-aagdghihdc:cdca;gdadg:#gggggg;sdci-hh7a:dd%;}a:ahhhiaa.aaaaa9fiasi {iasi-aagdghihdc:cdca;gdadg:#gggggg;sdci-hh7a:dd%;}a:hgihaa.aaaaa9fiasi {iasi-aagdghihdc:gcaagahca;gdad'
        + 'g:#ssssss;sdci-hh7a:dd%;}a:7daag.aaaaa9fiasi {iasi-aagdghihdc:cdca;gdadg:#ggbggg;sdci-hh7a:dd%;ggghdg:edhciag;}a:ahcd.aaaaa9fhgihaafhagihdc {iasi-aagdghihdc:cdca;gdadg:#gggggg;sdci-aah97i:idaa;sdci-hh'
        + '7a:dd%;}a:ahhhiaa.aaaaa9fhgihaafhagihdc {iasi-aagdghihdc:cdca;gdadg:#gggggg;sdci-aah97i:idaa;sdci-hh7a:dd%;}a:hgihaa.aaaaa9fhgihaafhagihdc {iasi-aagdghihdc:gcaagahca;gdadg:#ssssss;sdci-aah97i:idaa;sdc'
        + 'i-hh7a:dd%;}a:7daag.aaaaa9fhgihaafhagihdc {iasi-aagdghihdc:cdca;gdadg:#ggbggg;sdci-hh7a:dd%;sdci-aah97i:idaa;ggghdg:edhciag;}a:ahcd.aaaaa7fiasi {iasi-aagdghihdc:cdca;gdadg:#cdcdcd;}a:ahhhiaa.aaaaa7fia'
        + 'si {iasi-aagdghihdc:cdca;gdadg:#cdcdcd;}a:hgihaa.aaaaa7fiasi {iasi-aagdghihdc:gcaagahca;gdadg:#cdcdcd;}a:7daag.aaaaa7fiasi {iasi-aagdghihdc:gcaagahca;gdadg:#ggbggg;ggghdg:edhciag;}a:ahcd.aaaaahfiasi {'
        + 'iasi-aagdghihdc:cdca;gdadg:#cdcdcd;ahca-7ah97i:7ses;}a:ahhhiaa.aaaaahfiasi {iasi-aagdghihdc:cdca;gdadg:#cdcdcd;ahca-7ah97i:7ses;}a:hgihaa.aaaaahfiasi {iasi-aagdghihdc:gcaagahca;gdadg:#cdcdcd;ahca-7ah9'
        + '7i:7ses;}a:7daag.aaaaahfiasi {iasi-aagdghihdc:cdca;gdadg:#ggbggg;ggghdg:edhciag;ahca-7ah97i:7ses;}a:ahcd.gcaagahca {gdadg:#ssssss;iasi-aagdghihdc:gcaagahca;ggghdg:edhciag;}a:ahhhiaa.gcaagahca {gdadg:#'
        + 'ssssss;iasi-aagdghihdc:gcaagahca;}a:hgihaa.gcaagahca {iasi-aagdghihdc:gcaagahca;gdadg:#ssssss;}a:7daag.gcaagahca {iasi-aagdghihdc:gcaagahca;gdadg:#ggbggg;}.igahagggbih hcegi {ggghdg:edhciag;}.igahaggg'
        + 'bih hcegi:7daag.hchgihaa {ggghdg:aashgai;gdadg:#adadad;}a:7daag,a.sdggh,a:ahcd.sdggh,a:ahhhiaa.sdggh,a:7daag.sdggh,a:hgihaa.sdggh,.ihiehhi igiidc:7daag,.igahagggbih hcegi:7daag {iasi-aagdghihdc:cdca;g'
        + 'dadg:#ggbggg;ggghdg:edhciag;}h hb9 {idgaag:cdca;}ida9 {ehaahc9-gh97i:ses;ehaahc9-aasi:ses;ehaahc9-idiidb:ses;ehaahc9-ide:ses;bhg9hc-gh97i:ses;bhg9hc-aasi:ses;bhg9hc-ide:ses;bhg9hc-idiidb:ses;ihgd9gdgc'
        + 'a-gdadg:#gggggg;sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:bg%;}ihiaa {sdci-hh7a:9ab;}ihiaa ihiaa {sdci-hh7a:9ss%;}.aasigadhi  {sadhi:aasi;}i  {sdci-aah97i:idaa;}.igiidc {sdci-shbha9:sh7d'
        + 'bh,aghha,aaaaaihgh,hhch-haghs;ehaahc9:des;iasi-hah9c:gaciag;sadhi:aasi;}.ihhhgsgiidc {ehaahc9:ses;bhg9hc:ses;idgaag-hi9aa:cdca;ihgd9gdgca-gdadg:ighchehgaci;ggghdg:edhciag;}.ihhhgsgiidc .igiidcfiasi {a'
        + 'hca-7ah97i:7ses;sdci-hh7a:9ab;}.ihhhgsgiidc.bdghadaag .igiidcfiasi {gdadg:#ggbggg;}.ihhhgsgiidc.hchgihaa .igiidcfiasi {gdadg:#sgsgsg;ggghdg:aashgai;}.aasifigiidc {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hh'
        + 'ch-haghs;sdci-hh7a:s.dab;ehaahc9-ide:des;ehaahc9-aasi:des;ehaahc9-gh97i:des;iasi-hah9c:gaciag;sadhi:aasi;bhc-ahai7:dses;}.gh97ifigiidc {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:s.dab;eh'
        + 'aahc9:des;iasi-hah9c:gaciag;sadhi:gh97i;}.gdagbcf7ahaag {sdci-aah97i:idaa;sdci-hh7a:dd%;ahca-7ah97i:9des;gdadg:#ssssss;ehaahc9-ide:7es;ehaahc9-aasi:7es;ehaahc9-gh97i:7es;a7hia-hehga:cdaghe;iasi-hah9c:'
        + 'aasi;}.hgdcfgdagbcf7ahaag {ehaahc9-aasi:7des;}.ahihfgda i7 {iasi-hah9c:aasi;sdci-aah97i:cdgbha;}.ahihfgda .cd7hih {iasi-hah9c:gaciag;}#idddbhgdfihiaa i7 h {ehaahc9-aasi:9ses;}.ahihfgda {7ah97i:7des;ih'
        + 'gd9gdgca-gdadg:#gggggg;}.ahihfahhi9dagbc    {ehaahc9-aasi:des;ehaahc9-gh97i:des;ahca-7ah97i:7des;}.agdeadac {idgaag-idiidb:9es iahgd;idgaag-gh97i:9es iahgd;idgaag-aasi:9es #9s9s9s;idgaag-ide:9es #9s9s'
        + '9s;ahhhihahi9:7haaac;edhhihdc:hihdagia;ahai7:7sses;7-hcaas:9;ehaahc9:ses;ggghdg:edhciag;}.haaagi {ihgd9gdgca-gdadg:#g9gdga;sadhi:aasi;}haaagi.gghiaghh {sdci-hh7a:s.dab;ahai7:9cses;}.hbhaa {sdci-hh7a:d'
        + 'd%;sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;}.ihiaaaehgag  {ahai7:7ses;}.iasihcegi  {ehaahc9:des;bhg9hc:ses;aagihgha-hah9c:ide;}i7 {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-aah97i:idaa;'
        + 'sdci-hh7a:dd%;}.ihiaa  {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:9ab;sdci-aah97i:idaa;}.ahaga  {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:9ab;}.aaaaafiddaihg {gaahg:idi7;a'
        + 'hai7:hgid;7ah97i:gces;ihgd9gdgca-gdadg:#d77ahc;}.iddaihgfaasi {sadhi:aasi;ahai7:hgid;iasi-hah9c:gaciag;}.iddaihgfgh97i {sadhi:gh97i;ahai7:hgid;iasi-hah9c:gaciag;}aha.iddaihg {sadhi:aasi;}.iddaihgfid9f'
        + 'aasi {sadhi:aasi;}.iddaihgfid9 {gdadg:#ssssss;sadhi:aasi;}.iddaihgfid9fgh97i {sadhi:aasi;}.iddaihgfigiidc {sadhi:aasi;iasi-hah9c:gaciag;ggghdg:edhciag;ehaahc9:ces ses ces ses;bhg9hc:ses;idgaag:ses cdc'
        + 'a;ihgd9gdgca-gdadg:ighchehgaci;}.iddaihgfigiidc.hchgihaa {ggghdg:hgid;}.iddaihgfigiidcfhgdc {gaahg:gh97i;sadhi:cdca;bhg9hc-aasi:hgid;bhg9hc-gh97i:hgid;idgaag:ses;}.iddaihgfigiidc .igiidcfiasi,.iddaihg'
        + 'figiidc hehc {ahheah9:iadgd;sdci-hh7a:s.cab;ehaahc9-aasi:des;ehaahc9-gh97i:des;sdci-shbha9:aghha,aaaaaihgh,hhch-haghs;ahca-7ah97i:s.cab;iasi-aagdghihdc:cdca;}.iddaihgfigiidc.bdghadaag .igiidcfiasi {gd'
        + 'adg:#ggbggg;}.iddaihgfigiidc.hchgihaa .igiidcfiasi {gdadg:9gh9;}.iicfahih9dcigdafaasi  {sadhi:aasi;ehaahc9-aasi:des;}.cdaghe,.cdaghe ia,.iaehiaa {a7hia-hehga:cdaghe;}ihiaa.cdaghe,ihiaa.cdaghe ig,ia.ag'
        + 'he {a7hia-hehga:cdgbha;}.ihifhbhaafaasi {sadhi:aasi;}.ihifhbhaafgh97i  {sadhi:aasi;}.ihifhbhaafid9  {sadhi:aasi;sdci-hh7a:dd%;}.ihifhbhaafid9 h {ahca-7ah97i:7ses;ehaahc9-ide:7es;}.ihifhbhaafdssfaasi {'
        + 'sadhi:aasi;ahai7:7ses;ehaahc9-ide:7es;}.ihifhbhaafdssfgh97i  {sadhi:aasi;ehaahc9-ide:7es;}.ihifhbhaafdssfid9  {sadhi:aasi;sdci-hh7a:dd%;ehaahc9-ide:7es;}aha.ihifhbhaa {idgaag-aasi:9es hdaha #7a77hh;id'
        + 'gaag-gh97i:9es hdaha #7a77hh;idgaag-idiidb:9es hdaha #7a77hh;}aha.aaaaa9 {ahai7:hgid;gaahg:idi7;}aha.aaaaa9faasi  {sadhi:aasi;ehaahc9-aasi:des;ehaahc9-ide:7es;ehaahc9-idiidb:7es;7ah97i:9ges;}aha.aaaaa'
        + '9fgh97i {sadhi:gh97i;ehaahc9-aasi:des;ehaahc9-ide:7es;ehaahc9-idiidb:7es;7ah97i:9ges;}.aaaaa9fiasi {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;gdadg:#gggggg;sdci-hh7a:dd%;ehaahc9-aasi:7es;ehaahc9-g'
        + 'h97i:7es;}.aaaaa9fad9hc {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;gdadg:#gggggg;sdci-hh7a:dd%;sdci-aah97i:idaa;ehaahc9-aasi:des;ehaahc9-gh97i:des;}.aaaaa9fad9dgi {bhg9hc-gh97i:7es;}aha.ad9d  {sad'
        + 'hi:aasi;}.aaaaa7fiasi {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;gdadg:#i7i7i7;sdci-aah97i:idaa;ehaahc9-aasi:des;ehaahc9-gh97i:des;ahca-7ah97i:hhes;}.aaaaafadghihdc {gaahg:idi7;ahai7:hgid;7ah97i:7'
        + 'ces;ihgd9gdgca-gdadg:#d77ahc;edhhihdc:gaahihaa;}.adghihdcfaasi {bhg9hc-aasi:hes;sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:9ab;}.aaaaafigahagggbi {gaahg:idi7;ahai7:hgid;7ah97i:7ces;ihgd9g'
        + 'dgca-gdadg:#d77ahc;}.igahagggbifaasi {ahai7:hgid;bhg9hc-gh97i:7dses;}.igahagggbifgh97i {sadhi:gh97i;ahai7:hgid;ahai7:7gces;}.igahagggbifigiidc {sadhi:aasi;bhg9hc-aasi:ses;bhg9hc-gh97i:ses;bhg9hc-ide:9'
        + 'es;ggghdg:edhciag;7ah97i:7ces;ihgd9gdgca-gdadg:ighchehgaci;idgaag:cdca;ehaahc9:ses;}.igahagggbifhbh9a {bhg9hc-aasi:hes;bhg9hc-gh97i:hes;bhg9hc-ide:9es;ggghdg:edhciag;7ah97i:7ces;idgaag:cdca;}.igahaggg'
        + 'bifehi7fgdcihhcag {ihgd9gdgca-gdadg:a7hia;ahai7:hgid;ehaahc9-ide:ses;ehaahc9-idiidb:ses;}.igahagggbihcah {ahai7:bes;7ah97i:7ces;ihgd9gdgca-gdadg:#d77ahc;}.igahagggbifehi7figiidc {sadhi:aasi;bhg9hc-gh9'
        + '7i:9es;bhg9hc-ide:9es;bhg9hc-aasi:ses;}.cdsdgaag {idgaag:cdca;}.igahagggbifehi7fahcd {idgaag:cdca;}.igahagggbifehi7 {sadhi:aasi;}.igahagggbifehi7faasi,.igahagggbifehi7fgh97i {sdci-shbha9:sh7dbh,aghha,'
        + 'aaaaaihgh,hhch-haghs;sdci-hh7a:9ab;}.igahagggbifehi7fiasi {iasi-aagdghihdc:cdca;gdadg:#ssssss;sdci-hh7a:s.dab;ahca-7ah97i:7ges;bhg9hc-aasi:hes;}.hahgg7fehi7fgdcihhcag7 {sadhi:gh97i;ihgd9gdgca-gdadg:a7'
        + 'hia;gdadg:9gh9;ehaahc9-ide:ses;ehaahc9-idiidb:ses;7ah97i:7ges;idgaag:7es hdaha #d77ahc;}.hahgg7fhcegi7 {sadhi:aasi;ahai7:9gces;aagihgha-hah9c:bhaaaa;bhg9hc-aasi:9es;idgaag:7es hdaha a7hia;ihgd9gdgca-g'
        + 'dadg:a7hia;}#hahgg7iasi {sdci-shbha9:sh7dbh,dacaah,hhch-haghs;sdci-hh7a:9ab;}#hahgg7sddaihg {sdci-hh7a:9ab;}.hahgg7fehi7figiidc {sadhi:aasi;bhg9hc-aasi:ses;bhg9hc-ide:9es;bhg9hc-gh97i:9es;ggghdg:edhci'
        + 'ag;idgaag:cdca;}.ahgagidg9fehi7  {sadhi:aasi;}aha.ehi7faasi,aha.ehi7fgh97i {sadhi:aasi;sdci-aah97i:cdgbha;bhg9hc:ses;ahca-7ah97i:7des;ihgd9gdgca-gdadg:#d77ahc;}aha.ggggacifehi7figiidch  {ihgd9gdgca-gd'
        + 'adg:#d77ahc;sadhi:aasi;}aha.idddbhgdh {sadhi:aasi;ihgd9gdgca-gdadg:#d77ahc;7ah97i:7des;ahca-7ah97i:7des;}ga.idddbhgd {ihgd9gdgca-gdadg:#gsg9g9;}ah.idddbhgd {ahhi-hi9aa:cdca;ehaahc9-aasi:des;ehaahc9-id'
        + 'e:7es;ehaahc9-idiidb:ses;ehaahc9-gh97i:des;sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:s.dab;}ah.bhch9afidddbhgdh {ahhi-hi9aa:cdca;ehaahc9-aasi:des;ehaahc9-ide:7es;ehaahc9-idiidb:ses;ehaah'
        + 'c9-gh97i:des;sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;idgaag-ide:9es hdaha #7d7d7d;sdci-hh7a:s.dab;}aha.hahgg7  {sadhi:aasi;ahai7:hgid;ihgd9gdgca-gdadg:#d77ahc;}aha.9dd9aafhahgg7 {sadhi:gh97i;ihg'
        + 'd9gdgca-gdadg:#d77ahc;}aha.hahgg7fids  {sdci-aah97i:cdgbha;bhg9hc:ses;ahca-7ah97i:7des;sadhi:aasi;ihgd9gdgca-gdadg:#d77ahc;}.bacg {idgaag-idiidb:9es hdaha #cscscs;idgaag-gh97i:9es hdaha #cscscs;idgaag'
        + '-ide:9es hdaha #gggggg;idgaag-aasi:9es hdaha #gggggg;ihgd9gdgca-gdadg:#gggggg;sdci-shbha9:aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:s.dab;ehaahc9:ses;}aha.shaafbhch9ag  {ehaahc9:ses;ihgd9gdgca-gdadg:#s7sca'
        + '7;idgaag:9es hdaha #sgsgsg;ahai7:9ss%;sadhi:aasi;}aha.sddiag  {ahai7:hgid;sadhi:gh97i;ehaahc9-ide:7es;ehaahc9-idiidb:ses;}aha.bahhh9a {sadhi:aasi;sdci-aah97i:cdgbha;sdci-hh7a:dd%;gdadg:iahgd;bhg9hc:se'
        + 's;ahca-7ah97i:77es;ahai7:hgid;ehaahc9:7es;}.gh97ifgahgd {idgaag:9es hdaha #9s9s9s;ihgd9gdgca-gdadg:#gsgggg;sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:s.dab;ahhhihahi9:7haaac;edhhihdc:hihd'
        + 'agia;ahai7:97ses;7-hcaas:9;ehaahc9:9ses;ggghdg:edhciag;}aha.ehgdehhi {ihgd9gdgca-gdadg:#gggggg;idgaag:9es hdaha #b99h7h;ehaahc9:des;}aha.ehgdehhiagah {gaahg:idi7;ehaahc9:9ses;}.bhch9afeh9a {ihgd9gdgca'
        + '-gdadg:#ghghgh;}.gdbbaci {edhhihdc:gaahihaa;bhg9hc-ide:7es;ehaahc9:9ses;gaahg:gh97i;}.aaac9dbbaci {ihgd9gdgca:#gggggg;}.daa9dbbaci {ihgd9gdgca-gdadg:#ghghgh;idgaag-ide:#sgsgsg;idgaag-idiidb:#sgsgsg;}.'
        + 'haa9dbbaciagah {bhg9hc-idiidb:des;}.gdbbaciagi7dg {sdci-hh7a:9ab;sdci-aah97i:idaa;ehaahc9-idiidb:des;}.gdbbacisasi {sdci-hh7a:dd%;ehaahc9-idiidb:9es;}.gdbbacishbahihbe {sdci-hh7a:s.cab;}.gdbbaci7aaaia'
        + '97agdids {edhhihdc:hihdagia;gh97i:9ses;ide:9ses;ggghdg:edhciag;}aha.eh9afihiaa  {gaahg:idi7;ahai7:hgid;}aha.hhaafchah9hihdc {bhg9hc-ide:ses;}ia.hhaafchah9hihdc {ihgd9gdgca-hbh9a:gga(hi9aah/hhaafchafid'
        + '9.ge9);ihgd9gdgca-gaeahi:gaeahi-s;ahai7:9bdes;idgaag-gh97i:9es hdaha #sgsgsg;}.ihiehhi {bhg9hc-aasi:7ses;bhg9hc-ide:7ses;bhg9hc-idiidb:7ses;ehaahc9-aasi:9bes;}.ihiehhi igiidc {ihgd9gdgca-gdadg:ighcheh'
        + 'gaci;idgaag:ses cdca;bhg9hc:ses;ehaahc9:ses;ggghdg:edhciag;sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:9ab;iasi-hah9c:aasi;}.ihiehhi ah {ehaahc9-aasi:ses;ehaahc9-ide:ses;ehaahc9-gh97i:ses;'
        + 'ehaahc9-idiidb:ges;ahhi-hi9aa-i9ea:cdca;sdci-hh7a:s.dab;}.aaihfhiabfhgihaa {ahhi-hi9aa-hbh9a:gga(hbh9ah/haaagiaafhgihdc.9hs);}.aaihfhiabfhgihaa igiidc {sdci-aah97i:idaa;}aha.gh97ifeh9afgdciaci  {ahai7'
        + ':hgid;ihgd9gdgca-gdadg:a7hia;}aha.hbhaafhgifiddaihg {ihgd9gdgca-gdadg:#9s9s9s;7ah97i:7des;ehaahc9-idiidb:des;}aha.hgifigiidc  {sdci-hh7a:s.dab;ehaahc9-aasi:7es;ehaahc9-gh97i:7es;sadhi:aasi;iasi-hah9c:'
        + 'gaciag;}aha.eh9afihiaa  {bhg9hc:ses;}.eh9afihiaa hcegi,.eh9afihiaa hgibhi,.eh9afihiaa haaagi,.eh9afihiaa iasihgah,.sdgbfgdciaci iasihgah {sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:9ab;}a'
        + 'ha.eh9afahih {bhg9hc:9ses;sadhi:aasi;}aha.bdahafsdgb  {idgaag:9es hdaha #a9a9a9;bhc-ahai7:gases;}aha.sdgbfgdciaci  {bhg9hc:7as;gaahg:idi7;ahai7:hgid;}.sdgbfgdciaci h {sdci-hh7a:9ab;}aha.sdgbfihiaafihg'
        + '  {idgaag-aasi:9es hdaha #b99h7h;idgaag-gh97i:9es hdaha #b99h7h;gaahg:idi7;}.sdgbfihiaafiasi  {ahca-7ah97i:7aes;sdci-shbha9:sh7dbh,aghha,aaaaaihgh,hhch-haghs;sdci-hh7a:9ab;sdci-aah97i:idaa;gdadg:#hhhh'
        + 'hh;sdci-aah97i:idaa;aagihgha-hah9c:ihhaahca;bhg9hc:ses;ehaahc9-aasi:des;}.iicfeh9a9dcigdafaasi  {ehaahc9-ide:ges;sadhi:aasi;}.iicfeh9a9dcigdafgh97i {ehaahc9-ide:ges;sadhi:gh97i;}aha.sdgbfgdcigdah {gaa'
        + 'hg:idi7;}aha.ghahdfigiidch  {ehaahc9:des;}.aaig9sdgaag {idgaag:9es hdaha gaa;}.aaig9 {idgaag:9es hdaha #iii;}.haahcgaafhahgg7  {ahai7:hgid;gaahg:idi7;bhg9hc:9ses;ihgd9gdgca-gdadg:#ac7ahs;edhhihdc:gaah'
        + 'ihaa;}aha.hahgg7fid9  {edhhihdc:gaahihaa;ihgd9gdgca-gdadg:#h9h9h9;idgaag-idiidb:7es hdaha #d9a9sb;}.hahgg7fgdcihhcag {ahai7:hgid;bhg9hc-aasi:7ses;ehaahc9-ide:9ses;}aha.hahgg7fgefaasifgdgcag  {sadhi:aa'
        + 'si;}aha.hahgg7fgefgh97ifgdgcag {sadhi:gh97i;}.hahgg7fihiaa {sdci-hh7a:dd%;sdci-aah97i:idaa;ehaahc9-aasi:des;ehaahc9-ide:des;}.hahgg7fgghiaghh {ehaahc9-aasi:9ses;ehaahc9-gh97i:ses;ehaahc9-ide:des;sdci-'
        + 'hh7a:dd%;ihgd9gdgca-gdadg:#gggggg;idgaag:9es hdaha #sgsgsg;}aha.hahgg7figiidcfgda {ehaahc9-ide:des;idgaag-ide:9es hdaha #sgsgsg;sadhi:aasi;ahai7:9ss%;}aha.hahgg7figiidcfgdcihhcag {sadhi:gh97i;}aha.hah'
        + 'gg7fhaa9ghiaghhfgda {idgaag-idiidb:9es hdaha #sgsgsg;sadhi:aasi;ahai7:9ss%;7ah97i:7des;}aha.hahgg7fgghiaghhfgdcihhcag {idgaag:7es hdaha #d9a9sb;ehaahc9:des;}.hgdcehiaafiasi {sadhi:aasi;bhg9hc:ses;7ah9'
        + '7i:7des;ahca-7ah97i:7des;ehaahc9-gh97i:des;sdci-hh7a:dd%;sdci-aah97i:idaa;}aha.hgdc    {ahai7:7des;7ah97i:7des;sadhi:aasi;}a:ahcd.hahgg79ghiaghhfiasi {iasi-aagdghihdc:gcaagahca;gdadg:#ssssss;sdci-hh7a'
        + '{sadhi:aasi;ahhi-hi9aa:cdca;bhg9hc-ide:hes;}.7aae9dcihhcag {edhhihdc:hihdagia;ide:7es;gh97i:7es;bhg9hc:ses;ehaahc9:ses;idgaag:ses cdca;7-hcaas:g;ggghdg:edhciag;ahhhihahi9:hc7aghi;ihgd9gdgca-gdadg:ighc'
        + 'hehgaci;}.7aae9dcihhcagaihihg {bhg9hc:ses;ehaahc9:ses;ggghdg:edhciag;ahhhihahi9:hc7aghi;}.9gh-bdagaa .7aae9dcihhcag {gh97i:ges;}.9gh-ahhad9 .9gh-ehcaa .7aae9dcihhcag {gh97i:7ses;}.sdgb7hih  {sdci-hh7a'
        + ':9ab;}ihiaa.cdihs9shiaa {idgaag:ses;}ihiaa.cdihs9shiaa .aasi9dagbc {iasi-hah9c:gh97i;aagihgha-hah9c:ide;sdci-aah97i:idaa;}ihiaa.cdihs9shiaa .gh97i9dagbc {iasi-hah9c:aasi;}ihiaa.hgeagihiaa {bhg9hc:s s '
        + 's 7es;}ihiaa.hgeagihiaa iida9 ig ia.geadhaf7ahaag {idgaag-ide:9es hdaha g9i(9g7,9g7,9g7);idgaag-gh97i:9es hdaha g9i(9g7,9g7,9g7);idgaag-idiidb:cdca;idgaag-aasi:9es hdaha g9i(9g7,9g7,9g7);ihgd9gdgca:g9'
        + 'i(77d,77d,77d);ehaahc9:s;sdci-hh7a:s;7ah97i:hses;}ihiaa.hgeagihiaa iida9 ig ia.geadhaf7ahaag ihiaa {sdci-aah97i:ass;sdci-hh7a:9ab;ihgd9gdgca:ighchehgaci;gdadg:iahgd;ahai7:9ss%;bhg9hc:s;}ihiaa.hgeagihi'
        + 'aa iida9 ig ia.gdcihhchfgeadha {bhg9hc:s;ehaahc9-aasi:s;}aha.geadha {bhg9hc:s;ehaahc9:s;daagsada:hgid;7ah97i:7hses;ahai7:asses;idgaag:9es hdaha g9i(9g7,9g7,9g7);ihgd9gdgca:a7hia;}aha.geadha ihiaa {7ah'
        + '97i:9ss%;idgaag:cdca;}.geadha-daagaghia {}aha.geadha ihiaa iida9 ig {7ah97i:7des;}aha.geadha ihiaa iida9 ig#geadhafiahcdgda {7ah97i:hgid;}.geadhafsddiag {idgaag-ide:cdca;idgaag-gh97i:9es hdaha g9i(9g7'
        + ',9g7,9g7);idgaag-idiidb:9es hdaha g9i(9g7,9g7,9g7);idgaag-aasi:9es hdaha g9i(9g7,9g7,9g7);7ah97i:hses;ihgd9gdgca:g9i(77d,77d,77d);}.iaehiaa {sdci-aah97i:idaa;}.ihiaaf7ahaag {sdci-aah97i:idaa;sdci-hh7a'
        + ':9ab;gdadg:#ssssss;ahca-7ah97i:7hes;ahai7:9ss%;}.gh97ifihiaaf7ahaag {ahca-7ah97i:7hes;ahai7:hes;sdci-aah97i:idaa;gdadg:#ssssss;sdci-hh7a:9ab;}.aasifihiaaf7ahaag {ahca-7ah97i:7hes;ahai7:ges;sdci-aah97i'
        + '{ihgd9gdgca-gdadg:#gggggg;ia77bgd-abdas:ses;ia77bgd-ehgs:ses;ia77bgd-shsshf:ses;ia77bgd-shi:hces;faadbg-abdas:des;faadbg-ehgs:des;faadbg-shi:hces;faadbg-shsshf:ses;ghgs-abah:9ss%;}.aabhcfhaiahiaa    {'
        + 'sdci-hh7a:9ab;}#shaahgdgb {edhhihdc:hihdagia;ide:ses;aasi:ses;ahai7:ses;7ah97i:ses;}.aaaaafhgiihih    {ihgd9gdgca-gdadg:#gggggg;7ah97i:7ses;}.gdagbcf7ahaagfadc9 {sdci-hh7a:dd%;7ah97i:hses;gdadg:#sssss'
        + 's;}aha.ihifhaafeagbhhhhdch,aha.ihifihhhgfeagbhhhhdch {sadhi:aasi;ahai7:hgid;iasi-hah9c:gaciag;}aha.eagbhhhhdchbhhaehhi {bhg9hc:ses;ehaahc9-aasi:7ses;ehaahc9-ide:des;ehaahc9-idiidb:des;}aha.eagbhhhhdch'
        + 'bhhaehhi ga {bhg9hc:ses;ehaahc9:ses ses ses 9ses;}aha.hgdcehiaafiasi {sadhi:aasi;bhg9hc:ses;7ah97i:7des;ahca-7ah97i:7des;ehaahc9-gh97i:des;sdci-aah97i:idaa;}aha.hgdc    {ahai7:7des;7ah97i:7des;sadhi:a'
        + 'asi;}a.ahia {gdadg:#ggssss;sdci-aah97i:cdgbha;}a:ahhhiaa.ahia {gdadg:#ggssss;sdci-aah97i:cdgbha;}a:7daag.ahia {gdadg:#ggssss;sdci-aah97i:cdgbha;}a:hgihaa.ahia {gdadg:#ggssss;sdci-aah97i:cdgbha;}.ahia'
        + '{9heha:#ggssss;ghgs-hhbdas:idaa;}.gh97ifiddaihg {sadhi:gh97i;ehaahc9-gh97i:des;}aha.asfhahgg7fid9  {bhg9hc-aasi:hes;bhg9hc-gh97i:hes;bhg9hc-idiidb:9ses;idgaag-idiidb:7es hdaha #d9a9sb;}.asfhahgg7  {ah'
        + 'ai7:hgid;gaahg:idi7;7ah97i:9hses;ehaahc9-ide:ses;bhg9hc:ses;ihgd9gdgca-gdadg:#d77ahc;}aha.asfhahgg7faasiaca  {sadhi:aasi;}aha.asfhahgg7fgh97iaca {sadhi:gh97i;}.ahih h {sdci-hh7a:9ab;}.asfhahgg7fgdcihh'
        + 'cag {sadhi:aasi;bhg9hc-ide:des;}ia.asfhahgg7fiasi {sdci-hh7a:s.dab;}.asfhahgg7fiasi hcegi {sdci-hh7a:s.dab;}.asfhahgg7fiasi haaagi {sdci-hh7a:s.dab;}ia.asfihiaaaehgag {ahai7:9ses;}.asfihiaa9aaa {ehaah'
        + 'c9-aasi:9ses;ehaahc9-gh97i:des;}aha.hgihdcfhiae {ehaahc9-ide:7es;ehaahc9-idiidb:7es;ehaahc9-aasi:des;ehaahc9-gh97i:9ses;bhg9hc-gh97i:9des;ihgd9gdgca-gdadg:a7hia;idgaag-idiidb:7es dgihai;idgaag-gh97i:7'
        + 'es dgihai;ahai7:dd%;}aha.aaghhhdcfhiae  {ehaahc9-ide:7es;ehaahc9-idiidb:7es;ehaahc9-aasi:des;ehaahc9-gh97i:des;ihgd9gdgca-gdadg:a7hia;idgaag-idiidb:7es dgihai;idgaag-gh97i:7es dgihai;ahai7:dd%;}aha.i7'
        + 'ac  {ihgd9gdgca:#hhgggh;ehaahc9-ide:7es;ehaahc9-idiidb:7es;ehaahc9-aasi:7es;ehaahc9-gh97i:des;idgaag-idiidb:7es dgihai;idgaag-gh97i:7es dgihai;ahai7:dd%;}aha.i7acfida9 {ehaahc9-ide:des;ehaahc9-idiidb:'
        + 'des;ehaahc9-aasi:9ses;ehaahc9-gh97i:des;ahai7:dd%;}aha.aaha {ihgd9gdgca:#hhgggh;ehaahc9-ide:7es;ehaahc9-idiidb:7es;ehaahc9-aasi:7es;ehaahc9-gh97i:des;idgaag-idiidb:7es dgihai;idgaag-gh97i:7es dgihai;a'
        + 'hai7:dd%;}aha.aahafida9 {ehaahc9-ide:des;ehaahc9-idiidb:des;ehaahc9-aasi:9ses;ehaahc9-gh97i:des;ahai7:dd%;}aha.haafhiae {ehaahc9-ide:9ses;ehaahc9-idiidb:9ses;iasi-hah9c:gaciag;}aha.casifhiae  {ihgd9gd'
        + 'gca:#hhgggh;ehaahc9-ide:7es;ehaahc9-idiidb:7es;ehaahc9-aasi:7es;ehaahc9-gh97i:des;idgaag-idiidb:7es dgihai;idgaag-gh97i:7es dgihai;ahai7:dd%;}aha.hsfida9 {ehaahc9-ide:des;ehaahc9-idiidb:des;ehaahc9-aa'
        + 'si:9ses;ehaahc9-gh97i:des;ahai7:dd%;}aha.ehghbaiagh {ehaahc9-ide:des;ehaahc9-idiidb:des;ehaahc9-aasi:9ses;ehaahc9-gh97i:des;ahai7:dd%;}aha.eh9afida9  {ehaahc9-ide:9ses;ehaahc9-aasi:9ses;}aha.h7dgifhgi'
        + 'hdcfchba  {sdci-hh7a:9ss%;}aha.h7dgifaaghhhdcfchba  {sdci-hh7a:9ss%;}.gahaagfcdihshghihdc {ahheah9:cdca;}.gahaaghaabaci {edhhihdc:hihdagia;ide:-9es;aasi:-9ses;7ah97i:9es;ahca-7ah97i:9es;idgaag:cdca;eh'
        + 'aahc9:ses;bhg9hc:ses;ahai7:9es;daagsada:7haaac;}ihiaa.dig i7 aha {edhhihdc:gaahihaa;ide:-9ses;7ah97i:9es;daagsada:7haaac;}.idaaehiaah ahiaa,.ahiaa {sdci-aah97i:idaa;sdci-hh7a:9ab;}shaaahai.ghahddgdge '
        + '{ehaahc9:ses;idgaag:cdca;iasi-hah9c:aasi;}shaaahai.ghahddgdge aa9aca {ehaahc9:ses;}shaaahai.ghahddgdge aha {ehaahc9-aasi:7ses;ehaahc9-idiidb:des;}shaaahai.ghahddgdge ahiaa {ahheah9:iadgd;bhg9hc-aasi:9'
        + '79.ihiaa,77.ihiaa {bhg9hc:ses;}.9gh-bdagaa,.ahdhfihi7haa9dciaci,.hahgg7fid9,.haahcgaafhahgg7 {7ddb:9;}.eghcghehaehhi {ahhi-hi9aa-i9ea:cdca;}.ihiehhi igiidc,.aaaaa7fbacg igiidc,.aaaaahfbacg igiidc,.ihh'
        + 'hgsgiidc,.iddaihgfigiidc,.igahagggbihfahgchba hcegi,.shaaa9hiabsgdahagsgaa hcegi {ahai7:hgid;daagsada:ahhhiaa;}.gbaiaeaahahc9h {ehaahc9-aasi:7ses;sdci-aah97i:idaa;sdci-hh7a:9ss%;}.9ghaids {ahai7:9ss%;'
        + 'sdci-shbha9:sh7dbh,dacaah,hhch-haghs;sdci-hh7a:9ss%;ehaahc9:ses;bhg9hc:ses;idgaag-idiidb:ses;idgaag-aasi:ses;idgaag-gh97i:ses;ihgd9gdgca-gdadg:#gshghg;daagsada:7haaac;}.digids hcegi {ggghdg:aashgai;}.'
        + 'bgaihehhi {sadhi:aasi;ahheah9:hcahca;ehaahc9:s 7ses;bhg9hc:s;}.bgaihehhi .cd7hagah {ahhi-hi9aa:cdca;}.s9fgaciagidhhihdc {bhg9hc:ses hgid;}.ahdhfeh9a9dciaci {ihgd9gdgca-hbh9a:gga(hi9aah/ahdhfid9.ge9);i'
        + 'hgd9gdgca-gaeahi:gaeahi-9;}shca9haghaaaaagihdc,.asfhahgg7fid9,#aaaaa7,.aaaaa7fihifshaafaasi,.iddaihg,.iddaihgfid9,.aaaaa7fihih,.aaaaa7fbacg .ihifbha,.aaaaa7fihifshaafgh97i,aha.aaaaa7fhgihaa .ihifbha,.'
        + 'ahdhfaaaaa9,.gdagbcf7ahaagfadc9,.ahdhfeh9ashiaa,.ahdhfeh9agddiag,.igahagggbifehi7fgdcihhcag,.ggggacifehi7figiidch,.hahgg7fids,#aaaaah,.aaaaahfchah9hihdc,.aaaaahfhgihaa .ihifbha,.ahdhfihi .ihisd9,.ahdh'
        + 'fihi .haaagiaa .ihisd9,.ahdhfihighaa,#aaaaa9,.aaaaa9,aha.9ghaids .s7ag,aha.9ghaids .sig,aha.9ghaids .sig ia,.gdagbcf7ahaag,.ihifhbhaafid9,.ihifhbhaafdssfid9,.eagbfihifhaaagiaa .ihifhbhaafid9,.ahdhfaaa'
        + 'aah {ihgd9gdgca-hbh9a:gga(heghiahfgfd.ec9);ihgd9gdgca-gaeahi:gaeahi-s;}shca9haghaaaaagihdc {ihgd9gdgca-edhhihdc:-ses -ses;7ah97i:9gces;}.asfhahgg7fid9 {ihgd9gdgca-edhhihdc:-ses -9gces;7ah97i:97ses;}#a'
        + 'aaaa7,.aaaaa7fihifshaafaasi {ihgd9gdgca-edhhihdc:-ses -7aces;7ah97i:gces;}.iddaihg,.iddaihgfid9 {ihgd9gdgca-edhhihdc:-ses -h9aes;7ah97i:gces;}a.aaaaa7fihih,.aaaaa7fbacg .ihifbha,.aaaaa7fihifshaafgh97i'
        + ' {ihgd9gdgca-edhhihdc:-ses -hages;7ah97i:hhes;}aha.aaaaa7fhgihaa .ihifbha {ihgd9gdgca-edhhihdc:-ses -hdbes;7ah97i:hhes;}.ahdhfaaaaa9 {ihgd9gdgca-edhhihdc:-ses -ghses;7ah97i:h7es;}.gdagbcf7ahaagfadc9 {'
        + 'ihgd9gdgca-edhhihdc:-ses -ga7es;7ah97i:hses;}.ahdhfeh9ashiaa {ihgd9gdgca-edhhihdc:-ses -gd7es;7ah97i:7des;}.hahgg7fgefgh97ifgdgcag {ihgd9gdgca-edhhihdc:-h9es -99ges;ahai7:9ses;7ah97i:ces;}.hahgg7fid9 '
        + '{ihgd9gdgca-hbh9a:gga(hi9aah/haahcgaafehcaafid9.ge9);ihgd9gdgca-gaeahi:gaeahi-s;}.eh9afihiaa,aha.eh9afgdcigdah,aha.sdgbfgdcigdah,aha.9gh-ahhad9 aha.9gh-bdagaa aha.si,aha.gh97ifeh9afgdciaci aha.9gh-bda'
        + 'gaa aha.7a,aha.ggahiahh7hga9dciaciagah aha.9gh-bdagaa aha.si,aha.cdihs99dciaciagah aha.9gh-bdagaa aha.si,aha.agdesdshh7hga9dciaciagah aha.9gh-bdagaa aha.si,.sdgbfihiaafihg,aha.9gh-ahhad9 aha.9gh-bdaga'
        + 'a aha.7a,.hcaggaacfihiaashg,.ihiaaf7ahaag,.gh97ifihiaaf7ahaag,.aasifihiaaf7ahaag,.igiidcfid9,.hchgihaa .igiidcfid9 {ihgd9gdgca-hbh9a:gga(ihhaaeghiahfgfd.ec9);ihgd9gdgca-gaeahi:gaeahi-s;}.eh9afihiaa,ah'
        + 'a.eh9afgdcigdah,aha.sdgbfgdcigdah,aha.9gh-ahhad9 aha.9gh-bdagaa aha.si,aha.gh97ifeh9afgdciaci aha.9gh-bdagaa aha.7a,aha.ggahiahh7hga9dciaciagah aha.9gh-bdagaa aha.si,aha.cdihs99dciaciagah aha.9gh-bdag'
        + 'aa aha.si,aha.agdesdshh7hga9dciaciagah aha.9gh-bdagaa aha.si {ihgd9gdgca-edhhihdc:-ses -ses;7ah97i:7des;}.sdgbfihiaafihg,aha.9gh-ahhad9 aha.9gh-bdagaa aha.7a,.hcaggaacfihiaashg,.ihiaaf7ahaag,.gh97ifih'
        + 'iaaf7ahaag,.aasifihiaaf7ahaag {ihgd9gdgca-edhhihdc:-ses -7des;7ah97i:7aes;}.igiidcfid9 {edhhihdc:gaahihaa;bhg9hc-gh97i:7es;ehaahc9-gh97i:9hes;ehaahc9-aasi:9hes;bhg9hc-aasi:7es;a7hia-hehga:cdaghe;ihgd9'
        + 'gdgca-edhhihdc:-ses -ddes;7ah97i:77es;}.hchgihaa .igiidcfid9 {ihgd9gdgca-edhhihdc:-ses -bbes;7ah97i:77es;}.aashgaifad9d,.hchgihaa .igiidcfaasi,.igiidcfaasi,.igiidcfgh97i,.hchgihaa .igiidcfgh97i,.hgdcf'
        + 'hcsd,.hgdcfaggdg {ihgd9gdgca-hbh9a:gga(ihhaaeghiahfghgh.ec9);ihgd9gdgca-gaeahi:cd-gaeahi;}.aashgaifad9d {ihgd9gdgca-edhhihdc:-ses -ses;ahai7:c7es;7ah97i:hdes;}.hchgihaa .igiidcfaasi {ihgd9gdgca-edhhih'
        + 'dc:-c7es -ses;ahai7:9ges;7ah97i:77es;}.igiidcfaasi {edhhihdc:hihdagia;ide:ses;aasi:-7es;ihgd9gdgca-edhhihdc:-daes -ses;ahai7:9hes;7ah97i:77es;}.igiidcfgh97i {edhhihdc:hihdagia;ide:ses;gh97i:-7es;ihgd9'
        + 'gdgca-edhhihdc:-9sdes -ses;ahai7:9hes;7ah97i:77es;}.hchgihaa .igiidcfgh97i {ihgd9gdgca-edhhihdc:-977es -ses;ahai7:9hes;7ah97i:77es;}.hgdcfhcsd {ihgd9gdgca-edhhihdc:-c7es -77es;ahai7:9ges;7ah97i:9des;}'
        + '.hgdcfaggdg {ihgd9gdgca-edhhihdc:-daes -77es;ahai7:9ges;7ah97i:9ges;}';

      let largeNewValue = largeTest,
          len = largeTest.length,
          count = nextRandom() % 20,
          removeBound = len - (count * 100),
          logData = [];
      for (; count > 0; count--) {
        let removePos = nextRandom() % removeBound,
            removeLength = 1 + nextRandom() % 100;
        logData.push('(' + removePos + ', ' + removeLength + ')');
        largeNewValue = largeNewValue.substring(0, removePos) + largeNewValue.substring(removePos + removeLength);
      }
      log('len: ' + len + ' count: ' + count + ' removed ( ' + logData.join(', ') + ' )');

      let diffResult = diffWords(largeTest, largeNewValue);
      log('diffResult length: ' + diffResult.length);
      let removeCount = 0;
      let removeChanges = [], addChanges = [];
      for (let i = 0; i < diffResult.length; i++) {
        if (diffResult[i].removed) {
          log('remove Change ' + i, diffResult[i]);
          removeChanges.push(diffResult[i].value);
        } else if (diffResult[i].added) {
          log('add Change ' + i, diffResult[i]);
          addChanges.push(diffResult[i].value);
        } else {
          log('no Change ' + i, diffResult[i]);
          removeChanges.push(diffResult[i].value);
          addChanges.push(diffResult[i].value);
        }
      }

      log('diffResult remove length: ' + removeCount);
      function stripSpace(value) {
        return value.replace(/s+/g, '');
      }
      expect(stripSpace(removeChanges.join(''))).to.equal(stripSpace(largeTest));
      expect(stripSpace(addChanges.join(''))).to.equal(stripSpace(largeNewValue));
    });

    // Create patch
    const oldFile =
      'value\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'remove value\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'remove value\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'value\n'
      + 'context\n'
      + 'context';
    const newFile =
      'new value\n'
      + 'new value 2\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'add value\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'context\n'
      + 'new value\n'
      + 'new value 2\n'
      + 'context\n'
      + 'context';

    it('should generate a patch with default context size', function() {
      const expectedResult =
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\tOld Header\n'
        + '+++ testFileName\tNew Header\n'
        + '@@ -1,5 +1,6 @@\n'
        + '-value\n'
        + '+new value\n'
        + '+new value 2\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '@@ -7,9 +8,8 @@\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '-remove value\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '@@ -17,20 +17,21 @@\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '-remove value\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '+add value\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '-value\n'
        + '+new value\n'
        + '+new value 2\n'
        + ' context\n'
        + ' context\n'
        + '\\ No newline at end of file\n';

      const diffResult = createPatch('testFileName', oldFile, newFile, 'Old Header', 'New Header');
      expect(diffResult).to.equal(expectedResult);
    });

    it('should use the default context with frozen options', function() {
      const patch = createPatch('test', oldFile, newFile, '', '', Object.freeze({}));
      expect(patch).to.equal(createPatch('test', oldFile, newFile, '', '', {context: 4}));
    });

    it('should generate a patch with context size 0', function() {
      const expectedResult =
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\tOld Header\n'
        + '+++ testFileName\tNew Header\n'
        + '@@ -1,1 +1,2 @@\n'
        + '-value\n'
        + '+new value\n'
        + '+new value 2\n'
        + '@@ -11,1 +11,0 @@\n'
        + '-remove value\n'
        + '@@ -21,1 +20,0 @@\n'
        + '-remove value\n'
        + '@@ -29,0 +29,1 @@\n'
        + '+add value\n'
        + '@@ -34,1 +34,2 @@\n'
        + '-value\n'
        + '+new value\n'
        + '+new value 2\n';
        const diffResult = createPatch('testFileName', oldFile, newFile, 'Old Header', 'New Header', { context: 0 });
        expect(diffResult).to.equal(expectedResult);
    });

    it('should generate a patch with context size 2', function() {
      const expectedResult =
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\tOld Header\n'
        + '+++ testFileName\tNew Header\n'
        + '@@ -1,3 +1,4 @@\n'
        + '-value\n'
        + '+new value\n'
        + '+new value 2\n'
        + ' context\n'
        + ' context\n'
        + '@@ -9,5 +10,4 @@\n'
        + ' context\n'
        + ' context\n'
        + '-remove value\n'
        + ' context\n'
        + ' context\n'
        + '@@ -19,5 +19,4 @@\n'
        + ' context\n'
        + ' context\n'
        + '-remove value\n'
        + ' context\n'
        + ' context\n'
        + '@@ -28,9 +27,11 @@\n'
        + ' context\n'
        + ' context\n'
        + '+add value\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + ' context\n'
        + '-value\n'
        + '+new value\n'
        + '+new value 2\n'
        + ' context\n'
        + ' context\n'
        + '\\ No newline at end of file\n';
      const diffResult = createPatch('testFileName', oldFile, newFile, 'Old Header', 'New Header', { context: 2 });
      expect(diffResult).to.equal(expectedResult);
    });

    describe('headers handling', function() {
      it('should output headers only for identical files', function() {
        const expectedResult =
          'Index: testFileName\n'
          + '===================================================================\n'
          + '--- testFileName\tOld Header\n'
          + '+++ testFileName\tNew Header\n';
        const diffResult = createPatch('testFileName', oldFile, oldFile, 'Old Header', 'New Header');
        expect(diffResult).to.equal(expectedResult);
      });

      it('should omit headers if undefined', function() {
        const expectedResult =
          'Index: testFileName\n'
          + '===================================================================\n'
          + '--- testFileName\n'
          + '+++ testFileName\n';
        const diffResult = createPatch('testFileName', oldFile, oldFile);
        expect(diffResult).to.equal(expectedResult);
      });

      it('should safely handle empty inputs', function() {
        const expectedResult =
          'Index: testFileName\n'
          + '===================================================================\n'
          + '--- testFileName\n'
          + '+++ testFileName\n';
        const diffResult = createPatch('testFileName', '', '');
        expect(diffResult).to.equal(expectedResult);
      });

      it('should omit index with multiple file names', function() {
        const expectedResult =
          '===================================================================\n'
          + '--- foo\n'
          + '+++ bar\n';
        const diffResult = createTwoFilesPatch('foo', 'bar', '', '');
        expect(diffResult).to.equal(expectedResult);
      });

      it('should handle INCLUDE_HEADERS the same as not specifying options regarding headers', function() {
        const expectedResult =
          'Index: testFileName\n'
          + '===================================================================\n'
          + '--- testFileName\n'
          + '+++ testFileName\n'
          + '@@ -1,1 +1,1 @@\n'
          + '-foo\n'
          + '+bar\n';
        const diffResult1 = createTwoFilesPatch('testFileName', 'testFileName', 'foo\n', 'bar\n');
        const diffResult2 = createTwoFilesPatch('testFileName', 'testFileName', 'foo\n', 'bar\n', undefined, undefined, {});
        const diffResult3 = createTwoFilesPatch('testFileName', 'testFileName', 'foo\n', 'bar\n', undefined, undefined, { headerOptions: INCLUDE_HEADERS });
        expect(diffResult1).to.equal(expectedResult);
        expect(diffResult2).to.equal(expectedResult);
        expect(diffResult3).to.equal(expectedResult);
      });

      it('should respect FILE_HEADERS_ONLY', function() {
        const expectedResult =
          '--- testFileName\n'
            + '+++ testFileName\n'
            + '@@ -1,1 +1,1 @@\n'
            + '-foo\n'
            + '+bar\n';
        const diffResult = createTwoFilesPatch('testFileName', 'testFileName', 'foo\n', 'bar\n', undefined, undefined, {headerOptions: FILE_HEADERS_ONLY});
        expect(diffResult).to.equal(expectedResult);
      });

      it('should respect OMIT_HEADERS', function() {
        const expectedResult =
          '@@ -1,1 +1,1 @@\n'
            + '-foo\n'
            + '+bar\n';
        const diffResult = createTwoFilesPatch('testFileName', 'testFileName', 'foo\n', 'bar\n', undefined, undefined, {headerOptions: OMIT_HEADERS});
        expect(diffResult).to.equal(expectedResult);
      });

      it('should quote the Index line for file names that require quoting, like we do with the --- and +++ lines', function() {
        const fileName = 'x\n--- evil';
        const patch = createPatch(fileName, 'foo\n', 'bar\n');
        expect(patch).to.equal(
          'Index: "x\\n--- evil"\n'
          + '===================================================================\n'
          + '--- "x\\n--- evil"\n'
          + '+++ "x\\n--- evil"\n'
          + '@@ -1,1 +1,1 @@\n'
          + '-foo\n'
          + '+bar\n'
        );
        expect(parsePatch(patch)[0].oldFileName).to.equal(fileName);
      });

      it('should unquote a quoted Index line when parsing', function() {
        const patch =
          'Index: "x\\n--- evil"\n'
          + '===================================================================\n'
          + '--- "x\\n--- evil"\n'
          + '+++ "x\\n--- evil"\n'
          + '@@ -1,1 +1,1 @@\n'
          + '-foo\n'
          + '+bar\n';
        expect(parsePatch(patch)[0].index).to.equal('x\n--- evil');
      });
    });

    it('should respect maxEditLength', function() {
      expect(createPatch('test', 'line1\nline2\nline3\n', 'lineX\nlineY\nlineZ\nline42\n', 'header1', 'header2', {maxEditLength: 1})).to.be.undefined;
    });

    it('should not crash when encountering an enormous hunk', function() {
      // Regression test; we used to crash here due to lines like
      //   ret.push.apply(ret, hunk.lines);
      // and
      //   curRange.push(... contextLines(lines.slice(0, contextSize)));
      // in the patch creation code that fail in practice due to JS implementations having a
      // maximum argument count.
      expect(createTwoFilesPatch('foo', 'bar', '', 'foo\n'.repeat(1000000))).to.equal(
        '===================================================================\n'
        + '--- foo\n'
        + '+++ bar\n'
        + '@@ -0,0 +1,1000000 @@\n'
        + '+foo\n'.repeat(1000000)
      );
    });

    describe('ignoreWhitespace', function() {
      it('ignoreWhitespace: false', function() {
        const expectedResult =
          'Index: testFileName\n'
          + '===================================================================\n'
          + '--- testFileName\n'
          + '+++ testFileName\n'
          + '@@ -1,2 +1,2 @@\n'
          + '-line   \n'
          + '- line\n'
          + '\\ No newline at end of file\n'
          + '+line\n'
          + '+line\n'
          + '\\ No newline at end of file\n';

        const diffResult = createPatch('testFileName', 'line   \n line', 'line\nline', undefined, undefined, {ignoreWhitespace: false});
        expect(diffResult).to.equal(expectedResult);
      });

      it('ignoreWhitespace: true', function() {
        const expectedResult =
          'Index: testFileName\n'
          + '===================================================================\n'
          + '--- testFileName\n'
          + '+++ testFileName\n';

        const diffResult = createPatch('testFileName', 'line   \n line', 'line\nline', undefined, undefined, {ignoreWhitespace: true});
        expect(diffResult).to.equal(expectedResult);
      });

      it('emits context lines from the old text so the patch applies to it', function() {
        const oldStr = 'a \nb\nc\n';
        const newStr = 'a\nd\nc \n';

        // "a " and "c" compare equal to "a" and "c " under ignoreWhitespace,
        // but the hunks must show the old text's lines, not the new text's,
        // or the patch won't apply to the file it was diffed against:
        const patch = createPatch('testFileName', oldStr, newStr, undefined, undefined, {ignoreWhitespace: true});
        expect(patch).to.equal(
          'Index: testFileName\n'
          + '===================================================================\n'
          + '--- testFileName\n'
          + '+++ testFileName\n'
          + '@@ -1,3 +1,3 @@\n'
          + ' a \n'
          + '-b\n'
          + '+d\n'
          + ' c\n'
        );
        expect(applyPatch(oldStr, patch)).to.equal('a \nd\nc\n');
      });
    });

    describe('newlineIsToken', function() {
      // See https://github.com/kpdecker/jsdiff/pull/345#issuecomment-2255886105
      it("isn't allowed any more, since the patches produced were nonsense", function() {
        expect(() => {
          createPatch('testFileName', 'line\nline', 'line\r\nline', undefined, undefined, {newlineIsToken: true});
        }).to['throw']('newlineIsToken may not be used with patch-generation functions, only with diffing functions');
      });
    });

    it('takes an optional callback option', function(done) {
      createPatch(
        'test',
        'foo\nbar\nbaz\n', 'foo\nbarcelona\nbaz\n',
        'header1', 'header2',
        {callback: (res) => {
          expect(res).to.eql(
            'Index: test\n'
            + '===================================================================\n'
            + '--- test\theader1\n'
            + '+++ test\theader2\n'
            + '@@ -1,3 +1,3 @@\n'
            + ' foo\n'
            + '-bar\n'
            + '+barcelona\n'
            + ' baz\n'
          );
          done();
        }}
      );
    });

    it('lets you provide a callback by passing a function as the `options` parameter', function(done) {
      createPatch(
        'test',
        'foo\nbar\nbaz\n', 'foo\nbarcelona\nbaz\n',
        'header1', 'header2',
        res => {
          expect(res).to.eql(
            'Index: test\n'
            + '===================================================================\n'
            + '--- test\theader1\n'
            + '+++ test\theader2\n'
            + '@@ -1,3 +1,3 @@\n'
            + ' foo\n'
            + '-bar\n'
            + '+barcelona\n'
            + ' baz\n'
          );
          done();
        }
      );
    });

    it('still supports early termination when in async mode', function(done) {
      createPatch(
        'test',
        'foo\nbar\nbaz\n', 'food\nbarcelona\nbaz\n',
        'header1', 'header2',
        {
          maxEditLength: 1,
          callback: (res) => {
            expect(res).to.eql(undefined);
            done();
          }
        }
      );
    });
  });

  describe('ignoreNewlineAtEof', function() {
    it('does not put a missing-newline marker in the middle of a hunk', function() {
      const oldStr = 'a\nb';
      const newStr = 'a\nb\nc\n';

      // b is compared equal to b\n, but the old b has no newline and is
      // followed by c on the new side. A context line with a missing-newline
      // marker would apply the marker to both sides and join b and c; split it
      // into a removal and an addition instead.
      const patch = createPatch('testFileName', oldStr, newStr, undefined, undefined, {ignoreNewlineAtEof: true});
      expect(patch).to.equal(
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\n'
        + '+++ testFileName\n'
        + '@@ -1,2 +1,3 @@\n'
        + ' a\n'
        + '-b\n'
        + '\\ No newline at end of file\n'
        + '+b\n'
        + '+c\n'
      );
      expect(applyPatch(oldStr, patch)).to.equal(newStr);
    });
  });

  describe('stripTrailingCr', function() {
    it('stripTrailingCr: false', function() {
      const expectedResult =
      '===================================================================\n'
      + '--- foo\n'
      + '+++ bar\n'
      + '@@ -1,2 +1,2 @@\n'
      + '-line\n'
      + '+line\r\n'
      + ' line\n'
      + '\\ No newline at end of file\n';
      expect(createTwoFilesPatch(
        'foo',
        'bar',
        'line\nline',
        'line\r\nline',
        undefined,
        undefined,
        {stripTrailingCr: false}
      )).to.equal(expectedResult);
    });

    it('stripTrailingCr: true', function() {
      const expectedResult =
        '===================================================================\n'
        + '--- foo\n'
        + '+++ bar\n';
      expect(createTwoFilesPatch(
        'foo',
        'bar',
        'line\nline',
        'line\r\nline',
        undefined,
        undefined,
        {stripTrailingCr: true}
      )).to.equal(expectedResult);
    });

    it('keeps the old text\'s line endings in hunks so the patch applies to it', function() {
      const oldStr = 'a\r\nb\nc\r\n';
      const newStr = 'a\r\nX\nc\r\n';

      // Lines that stripTrailingCr compares as equal still have to appear in
      // the hunks with the old file's trailing \r, or the patch won't apply
      // to a file with (mixed) CRLF line endings:
      const patch = createPatch('testFileName', oldStr, newStr, undefined, undefined, {stripTrailingCr: true});
      expect(patch).to.equal(
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\n'
        + '+++ testFileName\n'
        + '@@ -1,3 +1,3 @@\n'
        + ' a\r\n'
        + '-b\n'
        + '+X\n'
        + ' c\r\n'
      );
      expect(applyPatch(oldStr, patch)).to.equal(newStr);
    });

    it('takes added lines from the new text so a CRLF file round-trips', function() {
      const oldStr = 'a\r\nb\r\nc\r\n';
      const newStr = 'a\r\nX\r\nc\r\n';

      const patch = createPatch('testFileName', oldStr, newStr, undefined, undefined, {stripTrailingCr: true});
      expect(patch).to.equal(
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\n'
        + '+++ testFileName\n'
        + '@@ -1,3 +1,3 @@\n'
        + ' a\r\n'
        + '-b\r\n'
        + '+X\r\n'
        + ' c\r\n'
      );
      expect(applyPatch(oldStr, patch)).to.equal(newStr);
    });

    it('keeps each side\'s line endings when old and new differ', function() {
      const oldStr = 'a\r\nb\r\n';
      const newStr = 'a\r\nX\n';

      const patch = createPatch('testFileName', oldStr, newStr, undefined, undefined, {stripTrailingCr: true});
      expect(patch).to.equal(
        'Index: testFileName\n'
        + '===================================================================\n'
        + '--- testFileName\n'
        + '+++ testFileName\n'
        + '@@ -1,2 +1,2 @@\n'
        + ' a\r\n'
        + '-b\r\n'
        + '+X\n'
      );
      expect(applyPatch(oldStr, patch)).to.equal(newStr);
    });
  });

  describe('#structuredPatch', function() {
    it('should handle files with the last line changed', function() {
      const res = structuredPatch(
        'oldfile', 'newfile',
        'line2\nline3\nline4\n', 'line2\nline3\nline5',
        'header1', 'header2'
      );
      expect(res).to.eql({
        oldFileName: 'oldfile', newFileName: 'newfile',
        oldHeader: 'header1', newHeader: 'header2',
        hunks: [{
          oldStart: 1, oldLines: 3, newStart: 1, newLines: 3,
          lines: [' line2', ' line3', '-line4', '+line5', '\\ No newline at end of file']
        }]
      });
    });

    it('takes an optional callback option', function(done) {
      structuredPatch(
        'oldfile', 'newfile',
        'foo\nbar\nbaz\n', 'foo\nbarcelona\nbaz\n',
        'header1', 'header2',
        {callback: (res) => {
          expect(res).to.eql({
            oldFileName: 'oldfile', newFileName: 'newfile',
            oldHeader: 'header1', newHeader: 'header2',
            hunks: [{
              oldStart: 1, oldLines: 3, newStart: 1, newLines: 3,
              lines: [' foo', '-bar', '+barcelona', ' baz']
            }]
          });
          done();
        }}
      );
    });

    it('lets you provide a callback by passing a function as the `options` parameter', function(done) {
      structuredPatch(
        'oldfile', 'newfile',
        'foo\nbar\nbaz\n', 'foo\nbarcelona\nbaz\n',
        'header1', 'header2',
        res => {
          expect(res).to.eql({
            oldFileName: 'oldfile', newFileName: 'newfile',
            oldHeader: 'header1', newHeader: 'header2',
            hunks: [{
              oldStart: 1, oldLines: 3, newStart: 1, newLines: 3,
              lines: [' foo', '-bar', '+barcelona', ' baz']
            }]
          });
          done();
        }
      );
    });

    it('sets oldHeader and newHeader to undefined if they are not provided', function() {
      const res = structuredPatch(
        'oldfile', 'newfile',
        'line2\nline3\nline4\n', 'line2\nline3\nline5'
      );
      expect(res).to.eql({
        oldFileName: 'oldfile', newFileName: 'newfile',
        oldHeader: undefined, newHeader: undefined,
        hunks: [{
          oldStart: 1, oldLines: 3, newStart: 1, newLines: 3,
          lines: [' line2', ' line3', '-line4', '+line5', '\\ No newline at end of file']
        }]
      });
    });

    describe('given options.maxEditLength', function() {
      const options = { maxEditLength: 1 };

      it('terminates early', function() {
        const res = structuredPatch(
          'oldfile', 'newfile',
          'line2\nline3\nline4\n', 'line2\nline3\nline5',
          'header1', 'header2', options
        );
        expect(res).to.be.undefined;
      });
    });
  });

  describe('#formatPatch', function() {
    it('preserves leading and trailing spaces in generated filenames', function() {
      for (const name of [' leading.txt', 'trailing.txt ', ' both ', ' ']) {
        const patch = structuredPatch(name, name, 'old\n', 'new\n');
        for (const options of [INCLUDE_HEADERS, FILE_HEADERS_ONLY]) {
          const [parsed] = parsePatch(formatPatch(patch, options));
          expect(parsed.oldFileName).to.equal(name);
          expect(parsed.newFileName).to.equal(name);
          if (options.includeIndex) {
            expect(parsed.index).to.equal(name);
          }
        }
      }
    });

    it('keeps filenames distinct in multi-file patches with trailing spaces', function() {
      const patches = ['file', 'file '].map(name => structuredPatch(name, name, 'old\n', 'new\n'));
      const parsed = parsePatch(formatPatch(patches));
      expect(parsed.map(patch => patch.newFileName)).to.deep.equal(['file', 'file ']);
    });

    it('preserves trailing spaces in Git patch filenames', function() {
      const patch = {...structuredPatch('a/file ', 'b/file ', 'old\n', 'new\n'), isGit: true};
      const [parsed] = parsePatch(formatPatch(patch));
      expect(parsed.oldFileName).to.equal('a/file ');
      expect(parsed.newFileName).to.equal('b/file ');
    });

    it('should generate a patch string from an input diff', function() {
      const res = formatPatch(structuredPatch(
        'oldfile', 'newfile',
        'line2\nline3\nline4\n', 'line2\nline3\nline5',
        'header1', 'header2'
      ));
      expect(res).to.equal(createTwoFilesPatch(
        'oldfile', 'newfile',
        'line2\nline3\nline4\n', 'line2\nline3\nline5',
        'header1', 'header2'
      ));
    });
    it('supports serializing an array of structured patch objects into a single patch file in unified diff format', function() {
      const patch = [
        {
          oldFileName: 'foo',
          oldHeader: '2023-12-29 15:48:17.976616966 +0000',
          newFileName: 'bar',
          newHeader: '2023-12-29 15:48:21.400516845 +0000',
          hunks: [
            {
              oldStart: 1,
              oldLines: 1,
              newStart: 1,
              newLines: 1,
              lines: [
                '-xxx',
                '+yyy'
              ]
            }
          ]
        },
        {
          oldFileName: 'baz',
          oldHeader: '2023-12-29 15:48:29.376283616 +0000',
          newFileName: 'qux',
          newHeader: '2023-12-29 15:48:32.908180343 +0000',
          hunks: [
            {
              oldStart: 1,
              oldLines: 1,
              newStart: 1,
              newLines: 1,
              lines: [
                '-aaa',
                '+bbb'
              ]
            }
          ]
        }
      ];
      expect(formatPatch(patch)).to.equal(
        '===================================================================\n' +
        '--- foo\t2023-12-29 15:48:17.976616966 +0000\n' +
        '+++ bar\t2023-12-29 15:48:21.400516845 +0000\n' +
        '@@ -1,1 +1,1 @@\n' +
        '-xxx\n' +
        '+yyy\n' +
        '\n' +
        '===================================================================\n' +
        '--- baz\t2023-12-29 15:48:29.376283616 +0000\n' +
        '+++ qux\t2023-12-29 15:48:32.908180343 +0000\n' +
        '@@ -1,1 +1,1 @@\n' +
        '-aaa\n' +
        '+bbb\n'
      );
    });
    it('should roughly be the inverse of parsePatch', function() {
      // There are so many differences in how a semantically-equivalent patch
      // can be formatted in unified diff format, AND in JsDiff's structured
      // patch format as long as https://github.com/kpdecker/jsdiff/issues/434
      // goes unresolved, that a stronger claim than "roughly the inverse" is
      // sadly not possible here.

      // Check 1: starting with a patch in uniform diff format, does
      // formatPatch(parsePatch(...)) round-trip?
      const uniformPatch = '===================================================================\n' +
        '--- baz\t2023-12-29 15:48:29.376283616 +0000\n' +
        '+++ qux\t2023-12-29 15:48:32.908180343 +0000\n' +
        '@@ -1,1 +1,1 @@\n' +
        '-aaa\n' +
        '+bbb\n';
      expect(formatPatch(parsePatch(uniformPatch))).to.equal(uniformPatch);

      // Check 2: starting with a structuredPatch, does formatting and then
      // parsing again basically round-trip as long as we wrap it in an array
      // to match the output of parsePatch?
      const patchObj = structuredPatch(
        'oldfile', 'newfile',
        'line2\nline3\nline4\n', 'line2\nline3\nline5',
        'header1', 'header2'
      );

      const roundTrippedPatch = parsePatch(formatPatch([patchObj]));

      expect(roundTrippedPatch).to.deep.equal([patchObj]);
    });

    describe('with headerOptions parameter', function() {
      const patch = {
        oldFileName: 'oldfile',
        oldHeader: 'old-timestamp',
        newFileName: 'newfile',
        newHeader: 'new-timestamp',
        hunks: [
          {
            oldStart: 1,
            oldLines: 1,
            newStart: 1,
            newLines: 1,
            lines: [
              '-old line',
              '+new line'
            ]
          }
        ]
      };

      const patchArray = [
        {
          oldFileName: 'file1',
          oldHeader: 'timestamp1',
          newFileName: 'file1',
          newHeader: 'timestamp2',
          hunks: [
            {
              oldStart: 1,
              oldLines: 1,
              newStart: 1,
              newLines: 1,
              lines: ['-a', '+b']
            }
          ]
        },
        {
          oldFileName: 'file2',
          oldHeader: 'timestamp3',
          newFileName: 'file2',
          newHeader: 'timestamp4',
          hunks: [
            {
              oldStart: 1,
              oldLines: 1,
              newStart: 1,
              newLines: 1,
              lines: ['-x', '+y']
            }
          ]
        }
      ];

      it('should include all headers with INCLUDE_HEADERS', function() {
        const result = formatPatch(patch, INCLUDE_HEADERS);
        const expected =
          '===================================================================\n' +
          '--- oldfile\told-timestamp\n' +
          '+++ newfile\tnew-timestamp\n' +
          '@@ -1,1 +1,1 @@\n' +
          '-old line\n' +
          '+new line\n';
        expect(result).to.equal(expected);
      });

      it('should include only file headers with FILE_HEADERS_ONLY', function() {
        const result = formatPatch(patch, FILE_HEADERS_ONLY);
        const expected =
          '--- oldfile\told-timestamp\n' +
          '+++ newfile\tnew-timestamp\n' +
          '@@ -1,1 +1,1 @@\n' +
          '-old line\n' +
          '+new line\n';
        expect(result).to.equal(expected);
      });

      it('should omit all headers with OMIT_HEADERS', function() {
        const result = formatPatch(patch, OMIT_HEADERS);
        const expected =
          '@@ -1,1 +1,1 @@\n' +
          '-old line\n' +
          '+new line\n';
        expect(result).to.equal(expected);
      });

      it('should work with array of patches and INCLUDE_HEADERS', function() {
        const result = formatPatch(patchArray, INCLUDE_HEADERS);
        const expected =
          'Index: file1\n' +
          '===================================================================\n' +
          '--- file1\ttimestamp1\n' +
          '+++ file1\ttimestamp2\n' +
          '@@ -1,1 +1,1 @@\n' +
          '-a\n' +
          '+b\n' +
          '\n' +
          'Index: file2\n' +
          '===================================================================\n' +
          '--- file2\ttimestamp3\n' +
          '+++ file2\ttimestamp4\n' +
          '@@ -1,1 +1,1 @@\n' +
          '-x\n' +
          '+y\n';
        expect(result).to.equal(expected);
      });

      it('should work with array of patches and FILE_HEADERS_ONLY', function() {
        const result = formatPatch(patchArray, FILE_HEADERS_ONLY);
        const expected =
          '--- file1\ttimestamp1\n' +
          '+++ file1\ttimestamp2\n' +
          '@@ -1,1 +1,1 @@\n' +
          '-a\n' +
          '+b\n' +
          '\n' +
          '--- file2\ttimestamp3\n' +
          '+++ file2\ttimestamp4\n' +
          '@@ -1,1 +1,1 @@\n' +
          '-x\n' +
          '+y\n';
        expect(result).to.equal(expected);
      });

      it('should throw an error when given an array of patches and OMIT_HEADERS', function() {
        // eslint-disable-next-line dot-notation
        expect(() => formatPatch(patchArray, OMIT_HEADERS)).to.throw();
      });

      it('should silently skip headers when filenames are undefined', function() {
        const patchWithNoFilenames = {
          oldFileName: undefined,
          newFileName: undefined,
          oldHeader: undefined,
          newHeader: undefined,
          hunks: [{
            oldStart: 1, oldLines: 1,
            newStart: 1, newLines: 1,
            lines: ['-old', '+new']
          }]
        };
        // All header options should silently skip headers when filenames
        // are undefined, rather than emitting "--- undefined" etc.
        const expectedOutput =
          '@@ -1,1 +1,1 @@\n' +
          '-old\n' +
          '+new\n';
        const expectedWithUnderline =
          '===================================================================\n' +
          '@@ -1,1 +1,1 @@\n' +
          '-old\n' +
          '+new\n';
        expect(formatPatch(patchWithNoFilenames, OMIT_HEADERS)).to.equal(expectedOutput);
        expect(formatPatch(patchWithNoFilenames, FILE_HEADERS_ONLY)).to.equal(expectedOutput);
        expect(formatPatch(patchWithNoFilenames, INCLUDE_HEADERS)).to.equal(expectedWithUnderline);
        expect(formatPatch(patchWithNoFilenames)).to.equal(expectedWithUnderline);
      });
    });

    it('should emit diff --git header for patches with isGit flag', function() {
      const patch = {
        oldFileName: 'a/file.txt',
        newFileName: 'b/file.txt',
        oldHeader: '',
        newHeader: '',
        isGit: true,
        hunks: [{
          oldStart: 1, oldLines: 1,
          newStart: 1, newLines: 1,
          lines: ['-old', '+new']
        }]
      };
      expect(formatPatch(patch)).to.equal(
        'diff --git a/file.txt b/file.txt\n' +
        '--- a/file.txt\n' +
        '+++ b/file.txt\n' +
        '@@ -1,1 +1,1 @@\n' +
        '-old\n' +
        '+new\n'
      );
    });

    it('should throw if oldFileName is missing or empty for a Git patch', function() {
      const patch = {
        newFileName: 'b/file.txt',
        oldHeader: '',
        newHeader: '',
        isGit: true,
        hunks: [{
          oldStart: 1, oldLines: 1,
          newStart: 1, newLines: 1,
          lines: ['-old', '+new']
        }]
      };
      // eslint-disable-next-line dot-notation
      expect(() => formatPatch(patch)).to.throw('oldFileName must be specified for Git patches');
    });

    it('should throw if newFileName is missing or empty for a Git patch', function() {
      const patch = {
        oldFileName: 'a/file.txt',
        oldHeader: '',
        newFileName: '',
        newHeader: '',
        isGit: true,
        hunks: [{
          oldStart: 1, oldLines: 1,
          newStart: 1, newLines: 1,
          lines: ['-old', '+new']
        }]
      };
      // eslint-disable-next-line dot-notation
      expect(() => formatPatch(patch)).to.throw('newFileName must be specified for Git patches');
    });

    it('should not mutate hunk objects', function() {
      const patch = {
        oldFileName: 'a/file.txt',
        newFileName: 'b/file.txt',
        oldHeader: '',
        newHeader: '',
        hunks: [{
          oldStart: 1, oldLines: 0,
          newStart: 1, newLines: 0,
          lines: []
        }]
      };
      formatPatch(patch);
      expect(patch.hunks[0].oldStart).to.equal(1);
      expect(patch.hunks[0].newStart).to.equal(1);
    });

    it('should ignore headerOptions for multi-file patches with isGit flag', function() {
      const patches = [
        {
          oldFileName: 'a/one.txt',
          newFileName: 'b/one.txt',
          oldHeader: '',
          newHeader: '',
          isGit: true,
          hunks: [{
            oldStart: 1, oldLines: 1,
            newStart: 1, newLines: 1,
            lines: ['-a', '+b']
          }]
        },
        {
          oldFileName: 'a/two.txt',
          newFileName: 'b/two.txt',
          oldHeader: '',
          newHeader: '',
          isGit: true,
          hunks: [{
            oldStart: 1, oldLines: 1,
            newStart: 1, newLines: 1,
            lines: ['-c', '+d']
          }]
        }
      ];
      const expected =
        'diff --git a/one.txt b/one.txt\n' +
        '--- a/one.txt\n' +
        '+++ b/one.txt\n' +
        '@@ -1,1 +1,1 @@\n' +
        '-a\n' +
        '+b\n' +
        '\n' +
        'diff --git a/two.txt b/two.txt\n' +
        '--- a/two.txt\n' +
        '+++ b/two.txt\n' +
        '@@ -1,1 +1,1 @@\n' +
        '-c\n' +
        '+d\n';
      // All three headerOptions values should produce identical output;
      // Git patches are self-delimiting via diff --git headers, so
      // OMIT_HEADERS should also not throw for multi-file patches:
      expect(formatPatch(patches, INCLUDE_HEADERS)).to.equal(expected);
      expect(formatPatch(patches, FILE_HEADERS_ONLY)).to.equal(expected);
      expect(formatPatch(patches, OMIT_HEADERS)).to.equal(expected);
    });

    describe('binary Git patches', function() {
      const fixtures = [
        ['modification',
          'diff --git a/foo.bin b/foo.bin\n' +
          'Binary files a/foo.bin and b/foo.bin differ\n'],
        ['creation',
          'diff --git a/new.bin b/new.bin\n' +
          'new file mode 100644\n' +
          'Binary files /dev/null and b/new.bin differ\n'],
        ['deletion',
          'diff --git a/old.bin b/old.bin\n' +
          'deleted file mode 100644\n' +
          'Binary files a/old.bin and /dev/null differ\n'],
        ['rename with changes',
          'diff --git a/old.bin b/new.bin\n' +
          'rename from old.bin\n' +
          'rename to new.bin\n' +
          'Binary files a/old.bin and b/new.bin differ\n'],
        ['copy with changes',
          'diff --git a/old.bin b/new.bin\n' +
          'copy from old.bin\n' +
          'copy to new.bin\n' +
          'Binary files a/old.bin and b/new.bin differ\n'],
        ['quoted filename',
          'diff --git "a/caf\\303\\251\\timage.bin" "b/caf\\303\\251\\timage.bin"\n' +
          'Binary files "a/caf\\303\\251\\timage.bin" and "b/caf\\303\\251\\timage.bin" differ\n']
      ];

      for (const [name, text] of fixtures) {
        it(`should preserve a binary ${name} when formatting`, function() {
          const parsed = parsePatch(text);
          expect(parsed[0].isBinary).to.equal(true);
          expect(formatPatch(parsed)).to.equal(text);
          expect(parsePatch(formatPatch(parsed))).to.deep.equal(parsed);
        });
      }

      it('should preserve binary flags in a mixed multi-file patch', function() {
        const text = fixtures[0][1] +
          '\n' +
          'diff --git a/text.txt b/text.txt\n' +
          '--- a/text.txt\n' +
          '+++ b/text.txt\n' +
          '@@ -1,1 +1,1 @@\n' +
          '-before\n' +
          '+after\n' +
          '\n' + fixtures[1][1];
        const parsed = parsePatch(text);
        expect(parsed).to.have.length(3);
        expect(parsed.map(patch => patch.isBinary)).to.deep.equal([true, undefined, true]);
        expect(parsePatch(formatPatch(parsed))).to.deep.equal(parsed);
      });
    });

    it('should emit rename headers for patches with isGit and isRename', function() {
      const patch = {
        oldFileName: 'a/old.txt',
        newFileName: 'b/new.txt',
        oldHeader: undefined,
        newHeader: undefined,
        isGit: true,
        isRename: true,
        hunks: []
      };
      expect(formatPatch(patch)).to.equal(
        'diff --git a/old.txt b/new.txt\n' +
        'rename from old.txt\n' +
        'rename to new.txt\n'
      );
    });

    it('should emit copy headers for patches with isGit and isCopy', function() {
      const patch = {
        oldFileName: 'a/original.txt',
        newFileName: 'b/copy.txt',
        oldHeader: undefined,
        newHeader: undefined,
        isGit: true,
        isCopy: true,
        hunks: []
      };
      expect(formatPatch(patch)).to.equal(
        'diff --git a/original.txt b/copy.txt\n' +
        'copy from original.txt\n' +
        'copy to copy.txt\n'
      );
    });

    it('should emit new file mode header for patches with isGit and isCreate', function() {
      const patch = {
        oldFileName: '/dev/null',
        newFileName: 'b/newfile.txt',
        oldHeader: '',
        newHeader: '',
        isGit: true,
        isCreate: true,
        hunks: [{
          oldStart: 1, oldLines: 0,
          newStart: 1, newLines: 1,
          lines: ['+hello']
        }]
      };
      expect(formatPatch(patch)).to.equal(
        'diff --git a/newfile.txt b/newfile.txt\n' +
        'new file mode 100644\n' +
        '--- /dev/null\n' +
        '+++ b/newfile.txt\n' +
        '@@ -0,0 +1,1 @@\n' +
        '+hello\n'
      );
    });

    it('should emit deleted file mode header for patches with isGit and isDelete', function() {
      const patch = {
        oldFileName: 'a/doomed.txt',
        newFileName: '/dev/null',
        oldHeader: '',
        newHeader: '',
        isGit: true,
        isDelete: true,
        hunks: [{
          oldStart: 1, oldLines: 1,
          newStart: 1, newLines: 0,
          lines: ['-goodbye']
        }]
      };
      expect(formatPatch(patch)).to.equal(
        'diff --git a/doomed.txt b/doomed.txt\n' +
        'deleted file mode 100644\n' +
        '--- a/doomed.txt\n' +
        '+++ /dev/null\n' +
        '@@ -1,1 +0,0 @@\n' +
        '-goodbye\n'
      );
    });

    it('should still emit rename headers with file headers if hunks are present', function() {
      const patch = {
        oldFileName: 'a/old.txt',
        newFileName: 'b/new.txt',
        oldHeader: '',
        newHeader: '',
        isGit: true,
        isRename: true,
        hunks: [{
          oldStart: 1, oldLines: 1,
          newStart: 1, newLines: 1,
          lines: ['-aaa', '+bbb']
        }]
      };
      expect(formatPatch(patch)).to.equal(
        'diff --git a/old.txt b/new.txt\n' +
        'rename from old.txt\n' +
        'rename to new.txt\n' +
        '--- a/old.txt\n' +
        '+++ b/new.txt\n' +
        '@@ -1,1 +1,1 @@\n' +
        '-aaa\n' +
        '+bbb\n'
      );
    });

    it('should round-trip a Git rename patch through formatPatch and parsePatch', function() {
      const original = {
        oldFileName: 'a/old.txt',
        newFileName: 'b/new.txt',
        oldHeader: '',
        newHeader: '',
        isGit: true,
        isRename: true,
        hunks: [{
          oldStart: 1, oldLines: 1,
          newStart: 1, newLines: 1,
          lines: ['-aaa', '+bbb']
        }]
      };
      const formatted = formatPatch(original);
      const parsed = parsePatch(formatted);
      expect(parsed).to.have.length(1);
      expect(parsed[0]).to.deep.equal(original);
    });
  });
});
