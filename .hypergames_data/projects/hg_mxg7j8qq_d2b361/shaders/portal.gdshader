shader_type spatial;
render_mode blend_add, depth_draw_opaque, cull_disabled;

uniform vec4 portal_color : source_color = vec4(0.12, 0.65, 0.95, 1.0);
uniform vec4 rim_color : source_color = vec4(0.95, 0.8, 0.2, 1.0);
uniform float speed : hint_range(0.1, 5.0) = 1.5;

void fragment() {
	vec2 uv = UV * 4.0 - vec2(2.0);
	float dist = length(uv);
	float wave = sin(dist * 8.0 - TIME * speed * 3.0) * 0.5 + 0.5;
	float swirl = atan(uv.y, uv.x) + TIME * speed;
	float pattern = sin(swirl * 5.0 + dist * 3.0) * 0.5 + 0.5;
	
	float fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.5);
	
	vec3 base = mix(portal_color.rgb, rim_color.rgb, wave * pattern);
	ALBEDO = base + rim_color.rgb * fresnel * 1.5;
	EMISSION = base * (1.2 + wave * 0.8) + rim_color.rgb * fresnel * 2.0;
	ALPHA = clamp((1.0 - dist * 0.4) + fresnel, 0.3, 1.0);
}
