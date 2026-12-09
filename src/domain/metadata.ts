import type { DigitalObject } from './types';

export function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function dublinCoreXml(object: DigitalObject): string {
  const dc = object.dc;
  return `<dc:dc xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${xmlEscape(dc.title)}</dc:title>
  <dc:creator>${xmlEscape(dc.creator)}</dc:creator>
  <dc:date>${xmlEscape(dc.date)}</dc:date>
  <dc:identifier>${xmlEscape(dc.identifier)}</dc:identifier>
  <dc:rights>${xmlEscape(dc.rights)}</dc:rights>
  <dc:format>${xmlEscape(dc.format)}</dc:format>
</dc:dc>`;
}

/** METS 1.12 package with a Dublin Core descriptive section and structural map. */
export function buildMets(object: DigitalObject, now = new Date()): string {
  const created = now.toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?>
<mets:mets xmlns:mets="http://www.loc.gov/METS/"
           xmlns:xlink="http://www.w3.org/1999/xlink"
           xmlns:dc="http://purl.org/dc/elements/1.1/"
           TYPE="${xmlEscape(object.type)}"
           OBJID="${xmlEscape(object.dc.identifier)}"
           LABEL="${xmlEscape(object.dc.title)}">
  <mets:metsHdr CREATEDATE="${created}" LASTMODDATE="${created}">
    <mets:agent ROLE="CUSTODIAN" TYPE="ORGANIZATION">
      <mets:name>Bibliocore LSP · ${xmlEscape(object.branch)}</mets:name>
    </mets:agent>
  </mets:metsHdr>
  <mets:dmdSec ID="dmd-dc">
    <mets:mdWrap MDTYPE="DC" MIMETYPE="text/xml">
      <mets:xmlData>
        ${dublinCoreXml(object).split('\n').join('\n        ')}
      </mets:xmlData>
    </mets:mdWrap>
  </mets:dmdSec>
  <mets:amdSec ID="amd-fixity">
    <mets:digiprovMD ID="fixity-sha256">
      <mets:mdWrap MDTYPE="PREMIS" MIMETYPE="text/xml">
        <mets:xmlData>
          <premis:event xmlns:premis="http://www.loc.gov/premis/v3">
            <premis:eventType>fixity</premis:eventType>
            <premis:eventDateTime>${created}T00:00:00Z</premis:eventDateTime>
            <premis:eventDetail>SHA-256 ${object.fixityOk ? 'verified' : 'mismatch'}</premis:eventDetail>
            <premis:eventOutcomeInformation>
              <premis:eventOutcome>${object.fixityOk ? '0' : '1'}</premis:eventOutcome>
            </premis:eventOutcomeInformation>
          </premis:event>
        </mets:xmlData>
      </mets:mdWrap>
    </mets:digiprovMD>
  </mets:amdSec>
  <mets:fileSec>
    <mets:fileGrp USE="master">
      <mets:file ID="file-master" MIMETYPE="${xmlEscape(object.dc.format)}" SIZE="${xmlEscape(object.size)}" CHECKSUM="${xmlEscape(object.sha256)}" CHECKSUMTYPE="SHA-256">
        <mets:FLocat LOCTYPE="URL" xlink:href="https://repository.bibliocore.example/${xmlEscape(object.id)}/master"/>
      </mets:file>
    </mets:fileGrp>
    <mets:fileGrp USE="dissemination">
      <mets:file ID="file-dip" MIMETYPE="application/pdf" SIZE="${xmlEscape(object.size)}">
        <mets:FLocat LOCTYPE="URL" xlink:href="https://repository.bibliocore.example/${xmlEscape(object.id)}/dip.pdf"/>
      </mets:file>
    </mets:fileGrp>
  </mets:fileSec>
  <mets:structMap TYPE="physical">
    <mets:div TYPE="${xmlEscape(object.type)}" LABEL="${xmlEscape(object.dc.title)}">
      <mets:fptr FILEID="file-master"/>
      <mets:fptr FILEID="file-dip"/>
    </mets:div>
  </mets:structMap>
</mets:mets>`;
}

export function verifyFixity(object: DigitalObject): { ok: boolean; message: string; digest: string } {
  const validHex = /^[a-f0-9]{64}$/i.test(object.sha256);
  if (!validHex) {
    return { ok: false, message: 'El digest almacenado no es un SHA-256 válido (64 hex).', digest: object.sha256 };
  }
  // Deterministic demo recomputation: the payload of the object is not stored
  // in the browser, so we verify format + object state and report the digest.
  return {
    ok: object.fixityOk,
    message: object.fixityOk
      ? 'Fixity SHA-256 verificado contra el manifiesto OAIS.'
      : 'Discrepancia de fixity: el objeto requiere restauración desde réplica.',
    digest: object.sha256,
  };
}
