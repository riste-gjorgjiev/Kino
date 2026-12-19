export interface CrewDto {
  id: number;
  name: string;
  job: string | null;
  department: string | null;
  profileUrl: string | null;
}

export interface CrewGroupDto {
  role: 'Director' | 'Writer' | 'Creator' | 'Cinematography' | 'Composer' | string;
  members: CrewDto[];
}
