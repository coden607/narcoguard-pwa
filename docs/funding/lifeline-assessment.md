# NarcoGuard and the FCC Lifeline program — eligibility assessment

**Status:** Internal planning draft, researched November 29, 2026. This is not an ETC petition, grant application, provider enrollment, or representation that NarcoGuard has a Lifeline partnership.

## Decision

**Lifeline is not a direct device-development grant.** The federal benefit lowers eligible consumers' monthly cost for qualifying voice or broadband service. Designated Eligible Telecommunications Carriers (ETCs) provide the qualifying service and claim reimbursement for eligible subscribers. The current USAC page lists a benefit up to $9.25/month for eligible subscribers, with an enhanced amount for qualifying Tribal lands. The benefit is not a general award paid to a watch developer.

The FCC has stated that Lifeline does not reimburse device costs. Providers may choose to supply devices, but Lifeline does not fund the equipment itself. Therefore, we should **not describe NarcoGuard's watch manufacturing cost as payable by Lifeline**. Seek separate funding for hardware, software development, training, and community implementation; explore Lifeline only as a connectivity/service partnership if a qualifying ETC confirms the proposed plan is eligible.

## What a provider must do

To provide Lifeline-supported service directly and receive federal reimbursement, a service provider must:

1. Create an FCC Lifeline compliance plan when applicable (including the FCC review path for qualifying resellers).
2. Obtain ETC designation from the state commission or the FCC, depending on jurisdiction.
3. Obtain a USAC 498 ID and an applicable Study Area Code (SAC).
4. Complete USAC system enrollment and subscriber eligibility/identity processes, including National Verifier, NLAD, and Representative Accountability Database roles as applicable.
5. Offer a qualifying voice and/or broadband service that meets current minimum service standards; enroll eligible subscribers; maintain required records; and submit accurate monthly reimbursement claims and annual filings.

New York has a Public Service Commission process for ETC designation. A New York petitioner has filed for designation to offer Lifeline service; this confirms the relevant state route, not that NarcoGuard is eligible or that an application would be approved.

**NarcoGuard's current readiness is unverified.** The repository documents a PWA and a wearable research concept; it does not establish that NarcoGuard is a telecommunications carrier/reseller offering qualifying voice or broadband service, has an approved service plan or carrier agreement, holds ETC designation, or has required USAC identifiers. A legal entity's current status and authority would also need verification. Do not file an ETC application or claim reimbursements until telecommunications counsel/regulatory support confirms a viable applicant and service model.

A **watch-only mobile-data plan** has not been verified as an eligible Lifeline service. The actual carrier must confirm that the service is a Lifeline-supported voice or broadband plan meeting current standards. One smartwatch by itself is not automatically a substitute for an eligible mobile voice/broadband service.

## Best path: partner with an existing ETC

The lower-barrier route is to approach a participating ETC and ask it to assess a limited, separately funded pilot. The carrier would remain responsible for subscriber eligibility, Lifeline service, consumer disclosures, claims, reporting, and telecom compliance. NarcoGuard could contribute a separately funded device and PWA-based resource-navigation experience only under a written agreement and after privacy, safety, operational, and accessibility review.

A potential partnership would need written answers to these questions:

- Does the ETC offer a Lifeline plan that can be used with the proposed device or watch?
- Does the plan meet current Lifeline service standards and permit the intended usage?
- Can the carrier provision, suspend, and—where supported—block the watch's eSIM/IMEI?
- Who pays for the hardware, replacement, connectivity beyond the Lifeline benefit, and customer support?
- What consent, identity verification, data separation, privacy/security, accessibility, repair, and lost-device processes apply?
- Does the provider consider the user-device pairing compatible with its Lifeline terms and one-benefit-per-household rules?
- What research/implementation approvals and evaluation metrics are needed for a pilot?

No carrier or ETC has agreed to participate. Do not use an ETC's name, logo, status, or support in a proposal without written authorization.

## Draft funding/partner narrative — for review, not submission

> NarcoGuard is developing a person-led resource-navigation PWA and a wearable research concept intended to help one enrolled user reach verified local services and essential resources. A future pilot would evaluate whether a user-controlled, paired device can make resource access easier within a participating carrier's qualifying service and a community partner's existing support pathway. Any Lifeline-supported voice or broadband plan would be provided by a participating ETC, which would retain responsibility for subscriber eligibility, service compliance, and reimbursement. Lifeline support would be applied to qualifying telecommunications service, not to the NarcoGuard watch or its development. Hardware and implementation costs would require a separate funding source. The pilot would measure feasibility, usability, referral-information accuracy, accessibility, and user choice; it would not claim that the device prevents overdose or produces clinical outcomes without appropriate evidence.

## One-user pairing, theft, and resale — accurate claim limits

### Proposed design controls (not all verified as implemented)

- Provision one watch to one enrolled person and bind its device identity to that person's account using a secure, account-authenticated activation flow.
- Keep personal profile and resource history encrypted and inaccessible without the paired user's authentication; minimize or avoid sensitive data stored on the watch.
- Require re-authentication to pair after reset; provide a revocation, lost-device, account-recovery, and replacement process.
- If supported by the carrier and device hardware, suspend the associated eSIM and block the reported IMEI; confirm technical and carrier requirements before claiming this.
- Offer a remote lock/revoke/wipe command when the watch next connects; state clearly that offline devices cannot receive remote commands until they reconnect.
- Preserve public emergency instructions that do not expose the owner's identity or records; assess safety before disabling all functionality after theft.
- Provide a user-controlled path to restore service or re-pair a replacement, with safeguards against fraudulent takeover.

### What we can and cannot claim

**Supportable after implementation and verification:** a stolen or unpaired watch should not expose the user's private data or access their account; the carrier may be able to suspend its line; activation controls can reduce unauthorized use and resale value.

**Do not claim:** the watch is impossible to steal, impossible to reset, permanently bricked, or impossible to resell. A person may sell the physical device, strip it for parts, bypass protections, or use it offline. Carrier IMEI/eSIM blocking, account locks, device recovery, and resale databases vary. Use wording such as **“designed to reduce unauthorized access and deter resale”**, not **“useless if stolen.”**

An assigned device is not a universal anti-theft solution. The proposal should explain identity binding as a privacy and accountability safeguard, show how lost or stolen devices are reported, and disclose replacement and safety consequences.

## Funding plan

- **Lifeline:** potential service/connectivity benefit through an ETC; not a watch/device grant.
- **Hardware, development, user training, and evaluation:** pursue separate NIH/NIDA, CDC, SAMHSA, state/local, philanthropic, or foundation funding that fits the specific research or community-service plan and eligible applicant.
- **Community/academic pilots:** use a qualified institution or eligible nonprofit/ETC as lead when required; define NarcoGuard as a technology/community partner only after agreement.
- **Public benefit claim:** do not estimate taxpayer savings, overdose reduction, or clinical benefit without an appropriate study and independently checkable evidence.

## Readiness checklist

- [ ] Decide whether to pursue an ETC application or a partnership with an existing ETC; partner route is the practical first step.
- [ ] Verify an eligible, legally active applicant and its authority to provide telecommunications service.
- [ ] Confirm the proposed voice/broadband service and device compatibility with USAC/FCC rules and current minimums.
- [ ] Identify a participating ETC and obtain written interest before describing a partnership.
- [ ] Secure separate hardware/development funding; Lifeline does not reimburse watch costs.
- [ ] Finalize technical requirements for pairing, encrypted storage, lost-device revocation, network suspension, replacement, and accessible recovery.
- [ ] Test the design and validate claims; do not advertise the watch as impossible to resell or fully useless if stolen.
- [ ] Review telecom, consumer-protection, privacy, security, accessibility, and research requirements with qualified partners.
- [ ] Present the finished narrative to Stephen for review before any external application, petition, or outreach.

No ETC petition, Lifeline provider enrollment, grant application, or partner outreach has been submitted or initiated by this draft.

## Official sources

- [USAC Lifeline overview and benefit amounts](https://www.usac.org/lifeline/)
- [USAC provider steps to join as an ETC](https://www.usac.org/lifeline/get-started/join-lifeline-as-an-etc/)
- [USAC current minimum service standards](https://www.usac.org/lifeline/rules-and-requirements/minimum-service-standards/)
- [USAC Lifeline reimbursement claim process](https://www.usac.org/lifeline/lifeline-claims-system-lcs/how-to-claim-reimbursement/)
- [FCC order stating Lifeline does not reimburse device costs](https://docs.fcc.gov/public/attachments/FCC-23-96A1_Rcd.pdf)
- [New York Public Service Commission ETC designation order](https://documents.dps.ny.gov/public/Common/ViewDoc.aspx?DocRefId=%7B523E42FE-D1B6-4CE5-A29A-DB0F346DE991%7D)
- [New York ETC designation proceeding example](https://documents.dps.ny.gov/public/MatterManagement/CaseMaster.aspx?MNO=24-C-0243&MatterSeq=73304)
